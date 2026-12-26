import { LoggerFactory } from '../logging/LoggerFactory'
import { readFile } from 'fs/promises'
import directoryTree, { type DirectoryTree } from 'directory-tree'
import path from 'path'
import { copyFileWithDirCreation } from '../util/FileCopier'
import EnhancementManager from '../enhancements/EnhancementManager'
import { WriteAndCreatePath } from '../util/WriteAndCreatePath'
import { FileBlacklist } from '../enhancements/FileBlacklist'
import { type Asset, ObjectType, Terrain, Unit, Camera, Region } from '../wc3maptranslator/data'
import { FormatConverters } from './formats/FormatConverters'
import { AssetsTranslator, CamerasTranslator, DoodadsTranslator, InfoTranslator, MapLightTranslator, ObjectsTranslator, RegionsTranslator, SoundsTranslator, StringsTranslator, TerrainTranslator, UnitsTranslator, WidgetGroupTranslator } from '../wc3maptranslator/translators'
import { type integer } from '../wc3maptranslator/CommonInterfaces'
import { type TargetProfile } from './Profile'
import TreeIterator from '../util/TreeIterator'
import { TriggerTranslatorOutput } from '../translator/TriggersTranslator'
import { CustomScriptsTranslatorOutput } from '../translator/CustomScriptsTranslator'
import { DoodadsTranslatorOutput } from '../wc3maptranslator/translators/DoodadsTranslator'
import PromiseSupplier from '../util/PromiseSupplier'
import { TerrainChunkifier } from '../enhancements/TerrainChunkifier'
import { TriggerComposer } from '../enhancements'
import { JSONConverter } from './formats/JSONConverter'
import { AsyncTaskContextWrapper } from '../logging/AsyncTaskContextWrapper'
import { FormatConverter } from './formats/FormatConverter'
import { WTStringResolver } from '../enhancements/WTStringResolver'
import { DeleteFilesAndFolders, TrackOutputFiles } from '../util/PathRemover'
import { translators, MapHeader } from '../translator'
import { ShadowMap } from '../translator/data/map/ShadowMap'
import { PathingMap } from '../translator/data/map/PathingMap'

const TriggersTranslator = translators.TriggersTranslator
const CustomScriptsTranslator = translators.CustomScriptsTranslator;
const MenuMapPreviewTranslator = translators.MenuMapPreviewTranslator;
const PathingMapTranslator = translators.PathingMapTranslator;
const ShadowMapTranslator = translators.ShadowMapTranslator;
const CampaignInfoTranslator = translators.CampaignInfoTranslator;

const log = LoggerFactory.createLogger('War2Json')

const recordedProfile: TargetProfile = {
  w3eFormatVersion: 0,
  unitsDooFormatVersion: 0,
  unitsDooFormatSubversion: 0,
  dooFormatVersion: 0,
  dooFormatSubversion: undefined,
  specialDooFormatVersion: undefined,
  w3rFormatVersion: 0,
  w3cFormatVersion: 0,
  w3sFormatVersion: 0,
  objectFormatVersion: 0,
  editorVersion: 0,
  impFormatVersion: 0,
  wtgFormatVersion: 0,
  wtgFormatSubversion: 0,
  wtgVariableFormatVersion: 0,
  wctFormatVersion: 0,
  wctFormatSubversion: 0,
  w3iFormatVersion: 0,
  mmpFormatVersion: 0,
  wpmFormatVersion: 0,
  w3fFormatVersion: undefined,
  w3lFormatVersion: undefined,
  w3grpFormatVersion: undefined
}

async function parseFileNoAsyncContext<T>(input: string, translator: ((buffer: Buffer) => Promise<T>)): Promise<T> {
  log.info('Parsing', input)
  const buffer = await readFile(input)
  const result = await translator(buffer)
  log.info('Finished parsing', input)
  return result
}

async function parseFile<T>(input: string, translator: ((buffer: Buffer) => Promise<T>)): Promise<T> {
  return AsyncTaskContextWrapper(async () => {
    return parseFileNoAsyncContext(input, translator)
  })
}

async function processFile<T>(input: string, output: string, translator: ((buffer: Buffer) => Promise<T>)): Promise<void> {
  await AsyncTaskContextWrapper(async () => {
    const json = await parseFileNoAsyncContext(input, translator)
    await WriteAndCreatePath(output, (FormatConverters[EnhancementManager.mapDataExtension] as FormatConverter).stringify(json), { encoding: 'utf8' })
    log.info('Finished exporting', output)
  })
}

function objectHandlerFactory(objectType: ObjectType) {
  return async (buffer: Buffer) => {
    const [objects, formatVersion] = ObjectsTranslator.warToJson(buffer, objectType)
    // save highest version object format version
    recordedProfile.objectFormatVersion = recordedProfile.objectFormatVersion < formatVersion ? formatVersion : recordedProfile.objectFormatVersion
    if (EnhancementManager.resolveStrings) {
      return WTStringResolver.dereferenceObjectStrings(objects)
    } else {
      return objects
    }
  }
}

export const War2TextService = {
  convert: async function (inputPath: string, outputPath: string, profile?: TargetProfile): Promise<void> {
    log.info(`Converting Warcraft III binaries in '${inputPath}' and outputting to, '${outputPath}'`)

    let foundInfo = false
    let editorVersionSupplier: Promise<integer>
    let editorVersionResolver: ((version: integer) => void) | undefined
    let editorVersionReject: ((reason?: unknown) => void) | undefined
    if (profile) {
      editorVersionSupplier = new Promise<integer>((resolve) => {
        resolve(profile.editorVersion)
      })
    } else {
      editorVersionSupplier = new Promise<integer>((resolve, reject) => {
        editorVersionResolver = resolve
        editorVersionReject = reject
      })
    }

    let foundStrings = false
    const [stringsFilePromise, stringsFileResolve, stringsFileReject] = PromiseSupplier<Record<string, string>>()

    let foundTerrain = false
    const [terrainFilePromise, terrainFileResolve, terrainFileReject] = PromiseSupplier<Terrain>()

    let foundShadowMap = false
    const [shadowMapPromise, shadowMapResolve, shadowMapReject] = PromiseSupplier<ShadowMap>()
    shadowMapPromise.catch((reason) => log.error(`Failed parsing shadow map: ${reason}`))

    let foundPathingMap = false
    const [pathingMapPromise, pathingMapResolve, pathingMapReject] = PromiseSupplier<PathingMap>()
    pathingMapPromise.catch((reason) => log.error(`Failed parsing pathing map: ${reason}`))

    let foundUnits = false
    const [unitsFilePromise, unitsFileResolve, unitsFileReject] = PromiseSupplier<Unit[]>()

    let foundDoodads = false
    const [doodadsFilePromise, doodadsFileResolve, doodadsFileReject] = PromiseSupplier<DoodadsTranslatorOutput>()

    let foundRegions = false
    const [regionsFilePromise, regionsFileResolve, regionsFileReject] = PromiseSupplier<Region[]>()

    let foundCameras = false
    const [camerasFilePromise, camerasFileResolve, camerasFileReject] = PromiseSupplier<Camera[]>()

    let foundImports = false
    const [importFilePromise, importFileResolve, importFileReject] = PromiseSupplier<Asset[]>()

    let foundTriggers = false
    const [triggerFilePromise, triggerFileResolve, triggerFileReject] = PromiseSupplier<TriggerTranslatorOutput>()

    let foundCustomScripts = false
    const [customScriptFilePromise, customScriptFileResolve, customScriptFileReject] = PromiseSupplier<CustomScriptsTranslatorOutput>()

    const promises: Promise<unknown>[] = []

    if (EnhancementManager.clearOutputDirectory) {
      TrackOutputFiles(outputPath)
    }

    for (const [, file] of TreeIterator<DirectoryTree>(directoryTree(inputPath, { attributes: ['type', 'extension'] }), (parent: directoryTree.DirectoryTree<Record<string, string>>) => {
      if (!FileBlacklist.isDirectoryTreeBlacklisted(parent)) {
        return parent.children
      }
    })) {
      if (FileBlacklist.isDirectoryTreeBlacklisted(file)) continue
      if (file.type === 'directory') continue
      const filename = file.name
      const outputFile = path.join(outputPath, path.relative(inputPath, file.path))
      if (filename.endsWith('.w3e')) {
        foundTerrain = true
        const handler = async (buffer: Buffer) => {
          const [terrain, formatVersion] = TerrainTranslator.warToJson(buffer)
          recordedProfile.w3eFormatVersion = formatVersion
          terrainFileResolve(terrain)
          return terrain
        }
        if (EnhancementManager.chunkifyMapData) {
          promises.push(parseFile(file.path, handler))
        } else {
          promises.push(processFile(file.path, outputFile + EnhancementManager.mapDataExtension, handler))
        }
      } else if (filename.endsWith('.shd')) {
        foundShadowMap = true
        const handler = async (buffer: Buffer) => {
          const terrain = await terrainFilePromise;
          const shadowMap = ShadowMapTranslator.warToJson(buffer, terrain.map.sizeX, terrain.map.sizeY)
          shadowMapResolve(shadowMap)
          return shadowMap
        }

        if (EnhancementManager.chunkifyMapData) {
          promises.push(parseFile(file.path, handler))
        } else {
          promises.push(processFile(file.path, outputFile + EnhancementManager.mapDataExtension, handler))
        }
      } else if (filename.endsWith('.wpm')) {
        foundPathingMap = true
        const handler = async (buffer: Buffer) => {
          const [pathingMap, formatVersion] = PathingMapTranslator.warToJson(buffer)
          recordedProfile.wpmFormatVersion = formatVersion
          pathingMapResolve(pathingMap)
          return pathingMap
        }

        if (EnhancementManager.chunkifyMapData) {
          promises.push(parseFile(file.path, handler))
        } else {
          promises.push(processFile(file.path, outputFile + EnhancementManager.mapDataExtension, handler))
        }
      } else if (filename.endsWith('.mmp')) {
        promises.push(processFile(file.path, outputFile + EnhancementManager.mapDataExtension, async (buffer: Buffer) => {
          const [previewMapIcons, formatVersion] = MenuMapPreviewTranslator.warToJson(buffer)
          recordedProfile.mmpFormatVersion = formatVersion
          return previewMapIcons;
        }))
      } else if (filename.endsWith('Units.doo')) {
        foundUnits = true
        const handler = async (buffer: Buffer) => {
          const [units, formatVersion, formatSubversion] = UnitsTranslator.warToJson(buffer, await editorVersionSupplier)
          recordedProfile.unitsDooFormatVersion = formatVersion
          recordedProfile.unitsDooFormatSubversion = formatSubversion
          unitsFileResolve(units)
          return units
        }
        if (EnhancementManager.chunkifyMapData) {
          promises.push(parseFile(file.path, handler))
        } else {
          promises.push(processFile(file.path, outputFile + EnhancementManager.mapDataExtension, handler))
        }
      } else if (filename.endsWith('.doo')) {
        foundDoodads = true
        const handler = async (buffer: Buffer) => {
          const [doodads, formatVersion, formatSubversion, specialDooFormatVersion] = DoodadsTranslator.warToJson(buffer, await editorVersionSupplier)
          recordedProfile.dooFormatVersion = formatVersion
          recordedProfile.dooFormatSubversion = formatSubversion
          recordedProfile.specialDooFormatVersion = specialDooFormatVersion
          doodadsFileResolve(doodads)
          return doodads
        }
        if (EnhancementManager.chunkifyMapData) {
          promises.push(parseFile(file.path, handler))
        } else {
          promises.push(processFile(file.path, outputFile + EnhancementManager.mapDataExtension, handler))
        }
      } else if (filename.endsWith('.w3r')) {
        foundRegions = true
        const handler = async (buffer: Buffer) => {
          const [rects, formatVersion] = RegionsTranslator.warToJson(buffer)
          recordedProfile.w3rFormatVersion = formatVersion
          regionsFileResolve(rects)
          return rects
        }
        if (EnhancementManager.chunkifyMapData) {
          promises.push(parseFile(file.path, handler))
        } else {
          promises.push(processFile(file.path, outputFile + EnhancementManager.mapDataExtension, handler))
        }
      } else if (filename.endsWith('.w3c')) {
        foundCameras = true
        const handler = async (buffer: Buffer) => {
          const [cameras, formatVersion] = CamerasTranslator.warToJson(buffer, await editorVersionSupplier)
          recordedProfile.w3cFormatVersion = formatVersion
          camerasFileResolve(cameras)
          return cameras
        }
        if (EnhancementManager.chunkifyMapData) {
          promises.push(parseFile(file.path, handler))
        } else {
          promises.push(processFile(file.path, outputFile + EnhancementManager.mapDataExtension, handler))
        }
      } else if (filename.endsWith('.w3s')) {
        promises.push(processFile(file.path, outputFile + EnhancementManager.mapDataExtension, async (buffer) => {
          const [sounds, formatVersion] = SoundsTranslator.warToJson(buffer)
          recordedProfile.w3sFormatVersion = formatVersion
          return sounds
        }))
      } else if (filename.endsWith('.w3f')) {
        promises.push(processFile(file.path, outputFile + EnhancementManager.mapDataExtension, async (buffer) => {
          const [campaignInfo, formatVersion, editorVersion] = CampaignInfoTranslator.warToJson(buffer)
          recordedProfile.w3fFormatVersion = formatVersion
          //recordedProfile.editorVersion = editorVersion
          return campaignInfo
        }))
      } else if (filename.endsWith('.w3u')) {
        promises.push(processFile(file.path, outputFile + EnhancementManager.mapDataExtension, objectHandlerFactory(ObjectType.Units)))
      } else if (filename.endsWith('.w3t')) {
        promises.push(processFile(file.path, outputFile + EnhancementManager.mapDataExtension, objectHandlerFactory(ObjectType.Items)))
      } else if (filename.endsWith('.w3a')) {
        promises.push(processFile(file.path, outputFile + EnhancementManager.mapDataExtension, objectHandlerFactory(ObjectType.Abilities)))
      } else if (filename.endsWith('.w3b')) {
        promises.push(processFile(file.path, outputFile + EnhancementManager.mapDataExtension, objectHandlerFactory(ObjectType.Destructables)))
      } else if (filename.endsWith('.w3d')) {
        promises.push(processFile(file.path, outputFile + EnhancementManager.mapDataExtension, objectHandlerFactory(ObjectType.Doodads)))
      } else if (filename.endsWith('.w3q')) {
        promises.push(processFile(file.path, outputFile + EnhancementManager.mapDataExtension, objectHandlerFactory(ObjectType.Upgrades)))
      } else if (filename.endsWith('.w3h')) {
        promises.push(processFile(file.path, outputFile + EnhancementManager.mapDataExtension, objectHandlerFactory(ObjectType.Buffs)))
      } else if (filename.endsWith('.wts')) {
        foundStrings = true
        if (EnhancementManager.resolveStrings || EnhancementManager.forceResolveStrings) {
          promises.push(parseFile(file.path, async (buffer: Buffer) => {
            const strings = StringsTranslator.warToJson(buffer)
            WTStringResolver.addStringSource(outputFile + EnhancementManager.mapDataExtension, strings)
            stringsFileResolve(strings)
            return strings
          }))
        } else {
          promises.push(processFile(file.path, outputFile + EnhancementManager.mapDataExtension, async (buffer: Buffer) => {
            const strings = StringsTranslator.warToJson(buffer)
            stringsFileResolve(strings)
            return strings
          }))
        }
      } else if (filename.endsWith('.wtg')) {
        foundTriggers = true
        promises.push(parseFile(file.path, async (buffer: Buffer) => {
          const [triggers, formatVersion, variableFormatVersion, formatSubversion] = TriggersTranslator.warToJson(buffer)
          recordedProfile.wtgFormatVersion = formatVersion
          recordedProfile.wtgVariableFormatVersion = variableFormatVersion
          recordedProfile.wtgFormatSubversion = formatSubversion
          triggerFileResolve(triggers)
          return triggers
        }))
      } else if (filename.endsWith('.wct')) {
        foundCustomScripts = true
        promises.push(parseFile(file.path, async (buffer: Buffer) => {
          const [output, formatVersion, formatSubversion] = CustomScriptsTranslator.warToJson(buffer)
          recordedProfile.wctFormatVersion = formatVersion
          recordedProfile.wctFormatSubversion = formatSubversion
          customScriptFileResolve(output)
          return output
        }))
      } else if (filename.endsWith('.w3i')) {
        foundInfo = true
        promises.push(processFile(file.path, outputFile + EnhancementManager.mapDataExtension, async (buffer: Buffer) => {
          const [info, formatVersion, editorVersion] = InfoTranslator.warToJson(buffer)
          recordedProfile.w3iFormatVersion = formatVersion
          recordedProfile.editorVersion = editorVersion
          editorVersionResolver?.(editorVersion)
          if (EnhancementManager.resolveStrings) {
            return WTStringResolver.dereferenceInfoStrings(info)
          }
          return info
        }))
      } else if (filename.endsWith('.imp')) {
        foundImports = true
        promises.push(parseFile(file.path, async (buffer) => {
          const [assets, formatVersion] = AssetsTranslator.warToJson(buffer)
          recordedProfile.impFormatVersion = formatVersion
          log.info('Read war3map.imp, found', assets.length, 'assets')
          importFileResolve(assets)
          return assets
        }))
      } else if (filename.endsWith('.w3l')) {
        promises.push(processFile(file.path, outputFile + EnhancementManager.mapDataExtension, async (buffer) => {
          const [mapLights, formatVersion] = MapLightTranslator.warToJson(buffer)
          recordedProfile.w3lFormatVersion = formatVersion
          return mapLights;
        }))
      } else if (filename.endsWith('.w3grp')) {
        promises.push(processFile(file.path, outputFile + EnhancementManager.mapDataExtension, async (buffer) => {
          const [widgetGroups, formatVersion] = WidgetGroupTranslator.warToJson(buffer)
          recordedProfile.w3grpFormatVersion = formatVersion
          return widgetGroups;
        }))
      } else {
        if (EnhancementManager.smartImport) {
          importFilePromise.then((assets: Asset[]) => {
            const relativeInput = path.relative(inputPath, file.path)
            let found = false
            for (const asset of assets) {
              if (path.normalize(asset.path) === path.normalize(relativeInput)) {
                found = true
                break
              }
            }
            if (found) {
              const outputFile = path.join(outputPath, EnhancementManager.importFolder, relativeInput)
              promises.push(copyFileWithDirCreation(file.path, outputFile))
            } else {
              promises.push(copyFileWithDirCreation(file.path, outputFile))
            }
          }).catch(() => {
            promises.push(copyFileWithDirCreation(file.path, outputFile))
          })
        } else {
          promises.push(copyFileWithDirCreation(file.path, outputFile))
        }
      }
    }

    const [triggerPromise, triggerResolve, triggerReject] = PromiseSupplier<void>()
    void Promise.allSettled([triggerFilePromise, customScriptFilePromise]).then(async ([triggers, customScripts]) => {
      if (triggers.status === 'fulfilled') {
        let triggerJson = triggers.value
        if (customScripts.status === 'fulfilled') {
          const csResult = customScripts.value
          // Combine custom scripts into trigger JSON
          for (let i = 0; i < triggerJson.scriptReferences.length; i++) {
            const scriptRef = triggerJson.scriptReferences[i]
            if (scriptRef != null) {
              scriptRef.script = csResult.scripts[i] as string
            }
          }

          (triggerJson.root as MapHeader).description = csResult.headerComment
        }

        if (EnhancementManager.forceResolveStrings) {
          WTStringResolver.dereferenceTriggerStrings(triggerJson)
        }

        if (EnhancementManager.composeTriggers) {
          await TriggerComposer.explodeTriggersJsonIntoSource(outputPath, (await triggerFilePromise).root)
            .then(triggerResolve, triggerReject)
        } else {
          await WriteAndCreatePath(path.join(outputPath, `${EnhancementManager.triggersFilename}${EnhancementManager.mapDataExtension}`), (FormatConverters[EnhancementManager.mapDataExtension] as FormatConverter).stringify(triggerJson.root), { encoding: 'utf8' })
            .then(triggerResolve, triggerReject)
        }
      } else {
        if (customScripts.status === 'fulfilled') {
          if (EnhancementManager.forceResolveStrings) {
            WTStringResolver.dereferenceScriptStrings(customScripts.value)
          }
          await WriteAndCreatePath(path.join(outputPath, `customScripts${EnhancementManager.mapDataExtension}`), (FormatConverters[EnhancementManager.mapDataExtension] as FormatConverter).stringify(customScripts.value), { encoding: 'utf8' })
            .then(triggerResolve, triggerReject)
        } else {
          triggerResolve()
        }
      }
    })
    promises.push(triggerPromise)

    if (EnhancementManager.chunkifyMapData) {
      const [promise, resolve, reject] = PromiseSupplier<void>()
      Promise.allSettled([terrainFilePromise, shadowMapPromise, pathingMapPromise, unitsFilePromise, doodadsFilePromise, regionsFilePromise, camerasFilePromise]).then(async ([terrain, shadow, pathing, units, doodads, regions, cameras]) => {
        if (terrain.status === 'rejected') {
          return reject('Cannot chunkify if terrain is missing.')
        }
        const unitsVal = units.status === 'fulfilled' ? units.value : []
        const shadowVal = shadow.status === 'fulfilled' ? shadow.value : undefined
        const pathingVal = pathing.status === 'fulfilled' ? pathing.value : undefined
        const doodadsVal = doodads.status === 'fulfilled' ? doodads.value : ({ doodads: [], specialDoodads: [] } as DoodadsTranslatorOutput)
        const regionsVal = regions.status === 'fulfilled' ? regions.value : []
        const camerasVal = cameras.status === 'fulfilled' ? cameras.value : []
        await TerrainChunkifier.chunkifyTerrain(outputPath, terrain.value, shadowVal, pathingVal, doodadsVal.doodads, doodadsVal.specialDoodads ?? [], unitsVal, regionsVal, camerasVal, EnhancementManager.chunkSize).then(resolve, reject)
      })
      promises.push(promise)
    }

    if (!EnhancementManager.resolveStrings && !EnhancementManager.forceResolveStrings) {
      stringsFilePromise.catch(reason => log.warn(reason))
    }

    if (!foundStrings) {
      stringsFileReject('Strings file not found.')
    }

    if (!foundInfo) {
      editorVersionReject?.('Editor version not supplied, nor is war3map.w3i file found.')
    }

    if (!foundTerrain) {
      terrainFileReject('Terrain file not found.')
    }

    if (!foundShadowMap) {
      shadowMapReject('Terrain shadow map file not found.')
    }

    if (!foundPathingMap) {
      pathingMapReject('Terrain pathing map file not found.')
    }

    if (!foundUnits) {
      unitsFileReject('Units file not found.')
    }

    if (!foundDoodads) {
      doodadsFileReject('Doodads file not found.')
    }

    if (!foundRegions) {
      regionsFileReject('Regions file not found.')
    }

    if (!foundCameras) {
      camerasFileReject('Cameras file not found.')
    }

    if (!foundImports) {
      importFileReject('Assets file list not found.')
    }

    if (!foundTriggers) {
      triggerFileReject('Trigger file not found.')
    }

    if (!foundCustomScripts) {
      customScriptFileReject('Custom scripts file not found.')
    }

    await Promise.all(promises)

    if (EnhancementManager.resolveStrings || EnhancementManager.forceResolveStrings) {
      await WTStringResolver.exportLeftoverStrings()
    }

    if (EnhancementManager.profileOutputPath != '') {
      log.info(`Writing target profile...`)
      await WriteAndCreatePath(EnhancementManager.profileOutputPath, JSONConverter.stringify(recordedProfile))
      log.info(`Profile generated at ${EnhancementManager.profileOutputPath}`)
    }

    if (EnhancementManager.clearOutputDirectory) {
      await DeleteFilesAndFolders()
    }
  }
}
