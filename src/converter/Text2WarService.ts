import path from 'path'
import { LoggerFactory } from '../logging/LoggerFactory'
import directoryTree, { type DirectoryTree } from 'directory-tree'
import { copyFileWithDirCreation } from '../util/FileCopier'
import { readFile } from 'fs/promises'
import EnhancementManager from '../enhancements/EnhancementManager'
import ImportComposer from '../enhancements/ImportComposer'
import { type TriggerContainer } from '../translator/data/TriggerContainer'
import { ContentType, type TriggerContent } from '../translator/data/content/TriggerContent'
import { type ScriptContent } from '../translator/data/properties/ScriptContent'
import { type MapHeader } from '../translator/data/MapHeader'
import { WriteAndCreatePath } from '../util/WriteAndCreatePath'
import { FileBlacklist } from '../enhancements/FileBlacklist'
import { TriggerComposer } from '../enhancements/TriggerComposer'
import { Camera, Info, MapLight, ObjectModificationTable, ObjectType, Region, Sound, Terrain, Unit, WidgetGroups, type Asset } from '../wc3maptranslator/data'
import { AssetsTranslator, CamerasTranslator, DoodadsTranslator, InfoTranslator, MapLightTranslator, ObjectsTranslator, RegionsTranslator, SoundsTranslator, StringsTranslator, TerrainTranslator, UnitsTranslator, WidgetGroupTranslator } from '../wc3maptranslator/translators'
import { FormatConverters } from './formats/FormatConverters'
import { type TriggerTranslatorOutput } from '../translator/TriggersTranslator'
import { type TargetProfile } from './Profile'
import TreeIterator from '../util/TreeIterator'
import { AsyncTaskContextWrapper } from '../logging/AsyncTaskContextWrapper'
import { TerrainChunkifier } from '../enhancements/TerrainChunkifier'
import { DoodadsTranslatorOutput } from '../wc3maptranslator/translators/DoodadsTranslator'
import PromiseSupplier from '../util/PromiseSupplier'
import { FormatConverter } from './formats/FormatConverter'
import { integer } from '../wc3maptranslator/CommonInterfaces'
import { ObjectDataMerger } from '../enhancements'
import { DeleteFilesAndFolders, TrackOutputFiles } from '../util/PathRemover'
import { translators } from '../translator'
import { ShadowMap } from '../translator/data/map/ShadowMap'
import { PathingMap } from '../translator/data/map/PathingMap'
import { MenuMapPreviewIcon } from '../translator/data/map/MenuMapPreview'
import { CampaignInfo } from '../translator/data/campaign/CampaignInfo'

const TriggersTranslator = translators.TriggersTranslator
const CustomScriptsTranslator = translators.CustomScriptsTranslator;
const MenuMapPreviewTranslator = translators.MenuMapPreviewTranslator;
const ShadowMapTranslator = translators.ShadowMapTranslator;
const PathingMapTranslator = translators.PathingMapTranslator;
const CampaignInfoTranslator = translators.CampaignInfoTranslator;

const log = LoggerFactory.createLogger('Json2War')

async function parseFileNoAsyncContext<T>(input: string): Promise<T> {
  log.info('Parsing', input)
  const data = (FormatConverters[EnhancementManager.mapDataExtension] as FormatConverter).parse(await readFile(input, { encoding: 'utf8' })) as object
  log.info('Finished parsing', input)
  return data as T
}

async function parseFile<T>(input: string): Promise<T> {
  return AsyncTaskContextWrapper(async () => {
    return parseFileNoAsyncContext(input)
  })
}

async function processDataNoAsyncContext<T>(data: T, output: string, translator: ((json: T) => Promise<Buffer>)): Promise<void> {
  return WriteAndCreatePath(output, await translator(data), { encoding: 'utf8' })
}

async function processData<T>(data: T, output: string, translator: ((json: T) => Promise<Buffer>)): Promise<void> {
  return AsyncTaskContextWrapper(async () => {
    log.info('Writing file', output)
    await processDataNoAsyncContext(data, output, translator)
    log.info(`Writing file ${output} complete`)
  })
}

async function processFile<T>(input: string, output: string, translator: ((json: T) => Promise<Buffer>)): Promise<void> {
  await AsyncTaskContextWrapper(async () => {
    log.info('Processing', input)
    const json = await parseFileNoAsyncContext<T>(input)
    await processDataNoAsyncContext(json, output, translator)
    log.info('Finished processing', output)
  })
}

async function processObjectDataFile(input: string, output: string, objectType: ObjectType, objectFormatVersion: integer, merge: boolean) {
  if (merge) {
    const objectData = await parseFile<ObjectModificationTable>(input)
    ObjectDataMerger.appendData(objectData, objectType, input, output)
  } else {
    return processFile<ObjectModificationTable>(input, output, async objects => ObjectsTranslator.jsonToWar(objects, objectType, objectFormatVersion))
  }
}

async function exportImportsFile(data: Asset[], output: string, profile: TargetProfile): Promise<void> {
  await AsyncTaskContextWrapper(async () => {
    log.info('Exporting generated war3map.imp file.')
    const buffer = AssetsTranslator.jsonToWar(data, profile.impFormatVersion)
    await WriteAndCreatePath(output, buffer)
    log.info('Finished exporting', output)
  })
}

async function exportObjectDataFile(data: ObjectModificationTable, type: ObjectType, output: string, profile: TargetProfile): Promise<void> {
  await AsyncTaskContextWrapper(async () => {
    log.info(`Exporting generated ${output} file.`)
    const buffer = ObjectsTranslator.jsonToWar(data, type, profile.objectFormatVersion)
    await WriteAndCreatePath(output, buffer)
    log.info('Finished exporting', output)
  })
}

function getAllContentForScriptFile(root: TriggerContainer): TriggerContent[] {
  const triggerStack: TriggerContent[] = [root]
  const result: TriggerContent[] = []
  while (triggerStack.length > 0) {
    const currentTrigger = triggerStack.pop()
    if (currentTrigger == null) continue
    switch (currentTrigger.contentType) {
      case ContentType.HEADER:
        result.push(currentTrigger)
      // eslint-disable-next-line no-fallthrough
      case ContentType.LIBRARY:
      case ContentType.CATEGORY:
        triggerStack.push(...(currentTrigger as TriggerContainer).children.toReversed())
        break
      case ContentType.CUSTOM_SCRIPT:
      case ContentType.TRIGGER:
      case ContentType.TRIGGER_SCRIPTED:
        result.push(currentTrigger)
        break
    }
  }

  return result
}

async function exportTriggers(triggersJson: MapHeader, output: string, profile: TargetProfile): Promise<void> {
  await AsyncTaskContextWrapper(async () => {
    const tasks: Promise<unknown>[] = []
    const triggerAndScript: TriggerTranslatorOutput = {
      root: triggersJson,
      scriptReferences: getAllContentForScriptFile(triggersJson) as ScriptContent[]
    }

    const triggerBuffer = TriggersTranslator.jsonToWar(triggerAndScript, profile.wtgFormatVersion, profile.wtgVariableFormatVersion, profile.wtgFormatSubversion)
    tasks.push(WriteAndCreatePath(path.join(output, 'war3map.wtg'), triggerBuffer)
      .then(() => log.info('Finished exporting triggers.')))

    const scriptArg: { headerComment: string, scripts: string[] } = { headerComment: '', scripts: [] }
    for (const trigger of triggerAndScript.scriptReferences) {
      if (trigger != null) {
        if ((trigger as MapHeader).children != null) { // Found header
          scriptArg.headerComment = trigger.description
        }
        scriptArg.scripts.push(trigger.script ?? '')
      } else {
        scriptArg.scripts.push('')
      }
    }

    const scriptBuffer = CustomScriptsTranslator.jsonToWar(scriptArg, profile.wctFormatVersion, profile.wctFormatSubversion)
    tasks.push(WriteAndCreatePath(path.join(output, 'war3map.wct'), scriptBuffer)
      .then(() => log.info('Finished exporting custom scripts.')))

    await Promise.all(tasks)
  })
}

export const Text2WarService = {
  async convert(inputPath: string, outputPath: string, profile: TargetProfile): Promise<void> {
    log.info(`Converting Warcraft III json data in '${inputPath}' and outputting to '${outputPath}'`)

    const promises: Promise<unknown>[] = []
    const objectDataPromises: Promise<unknown>[] = []
    let importDirectoryTree: DirectoryTree<Record<string, unknown>> | null = null

    if (EnhancementManager.clearOutputDirectory) {
      TrackOutputFiles(outputPath)
    }
    let foundTerrain = false;
    const [terrainPromise, terrainResolve, terrainReject] = PromiseSupplier<Terrain>()

    for (const [, file] of TreeIterator<DirectoryTree>(directoryTree(inputPath, { attributes: ['type', 'extension'] }), (parent: directoryTree.DirectoryTree<Record<string, string>>) => {
      if (FileBlacklist.isDirectoryTreeBlacklisted(parent)) return
      if (EnhancementManager.smartImport && parent.path.endsWith(EnhancementManager.importFolder)) {
        importDirectoryTree = parent
        return // skip imports
      }

      if (EnhancementManager.composeTriggers && parent.path.endsWith(EnhancementManager.sourceFolder)) {
        log.debug('ComposeTriggers requested')
        promises.push((async (): Promise<void> => {
          const triggerJson = await TriggerComposer.composeTriggerJson(parent) as MapHeader
          await exportTriggers(triggerJson, outputPath, profile)
        })())
        return // skip triggers
      }

      if (EnhancementManager.chunkifyMapData && parent.path.endsWith(EnhancementManager.chunkifiedTerrainFolder)) {
        log.debug('ChunkifyMapData requested')
        foundTerrain = true

        promises.push((async (): Promise<void> => {
          const [terrain, shadowMap, pathingMap, doodads, specialDoodads, units, regions, cameras] = await TerrainChunkifier.composeTerrain(parent)
          const mapDataPromises: Promise<unknown>[] = []

          terrainResolve(terrain)
          mapDataPromises.push(processData(terrain, path.join(outputPath, 'war3map.w3e'),
            async terrain => TerrainTranslator.jsonToWar(terrain, profile.w3eFormatVersion)))
          if (shadowMap) {
            mapDataPromises.push(processData(shadowMap, path.join(outputPath, 'war3map.shd'),
              async shadowMap => ShadowMapTranslator.jsonToWar(shadowMap, terrain.map.sizeX, terrain.map.sizeY)))
          }
          if (pathingMap) {
            mapDataPromises.push(processData(pathingMap, path.join(outputPath, 'war3map.wpm'),
              async pathingMap => PathingMapTranslator.jsonToWar(pathingMap, profile.wpmFormatVersion)))
          }
          mapDataPromises.push(processData({ doodads, specialDoodads }, path.join(outputPath, 'war3map.doo'),
            async ({ doodads, specialDoodads }) => DoodadsTranslator.jsonToWar({ doodads, specialDoodads }, profile.dooFormatVersion, profile.dooFormatSubversion, profile.specialDooFormatVersion, profile.editorVersion)))
          mapDataPromises.push(processData(units, path.join(outputPath, 'war3mapUnits.doo'),
            async units => UnitsTranslator.jsonToWar(units, profile.unitsDooFormatVersion, profile.unitsDooFormatSubversion, profile.editorVersion)))
          mapDataPromises.push(processData(regions, path.join(outputPath, 'war3map.w3r'),
            async regions => RegionsTranslator.jsonToWar(regions, profile.w3rFormatVersion)))
          mapDataPromises.push(processData(cameras, path.join(outputPath, 'war3map.w3c'),
            async cameras => CamerasTranslator.jsonToWar(cameras, profile.w3cFormatVersion, profile.editorVersion)))
          await Promise.all(mapDataPromises)
        })())
        return // skip map chunks
      }
      return parent.children
    })) {
      if (FileBlacklist.isDirectoryTreeBlacklisted(file)) continue
      if (file.type === 'directory') continue

      // TODO: when chunkify and both normal files detected, merge?
      const filename = file.name
      const outputFile = path.join(outputPath, path.relative(inputPath, file.path))
      const translatedOutputFile = outputFile.substring(0, outputFile.lastIndexOf('.')) // remove final extension
      if (filename.endsWith(`.w3e${EnhancementManager.mapDataExtension}`)) {
        if (EnhancementManager.chunkifyMapData) {
          log.warn(`Detected war3map.w3e${EnhancementManager.mapDataExtension} but Chunkify Map Data option is requested, will ignore this file.`)
        } else {
          foundTerrain = true
          promises.push(processFile<Terrain>(file.path, translatedOutputFile,
            async (terrain) => {
              terrainResolve(terrain)
              return TerrainTranslator.jsonToWar(terrain, profile.w3eFormatVersion)
            })
          )
        }
      } else if (filename.endsWith(`.shd${EnhancementManager.mapDataExtension}`)) {
        if (EnhancementManager.chunkifyMapData) {
          log.warn(`Detected war3map.shd${EnhancementManager.mapDataExtension} but Chunkify Map Data option is requested, will ignore this file.`)
        } else {
          promises.push(processFile<ShadowMap>(file.path, translatedOutputFile,
            async shadowMap => ShadowMapTranslator.jsonToWar(shadowMap, (await terrainPromise).map.sizeX, (await terrainPromise).map.sizeY)
          ))
        }
      } else if (filename.endsWith(`.wpm${EnhancementManager.mapDataExtension}`)) {
        if (EnhancementManager.chunkifyMapData) {
          log.warn(`Detected war3map.wpm${EnhancementManager.mapDataExtension} but Chunkify Map Data option is requested, will ignore this file.`)
        } else {
          promises.push(processFile<PathingMap>(file.path, translatedOutputFile,
            async pathingMap => PathingMapTranslator.jsonToWar(pathingMap, profile.wpmFormatVersion)
          ))
        }
      } else if (filename.endsWith(`Units.doo${EnhancementManager.mapDataExtension}`)) {
        if (EnhancementManager.chunkifyMapData) {
          log.warn(`Detected war3mapUnits.doo${EnhancementManager.mapDataExtension} but Chunkify Map Data option is requested, will ignore this file.`)
        } else {
          promises.push(processFile<Unit[]>(file.path, translatedOutputFile,
            async units => UnitsTranslator.jsonToWar(units, profile.unitsDooFormatVersion, profile.unitsDooFormatSubversion, profile.editorVersion))
          )
        }
      } else if (filename.endsWith(`.doo${EnhancementManager.mapDataExtension}`)) {
        if (EnhancementManager.chunkifyMapData) {
          log.warn(`Detected war3map.doo${EnhancementManager.mapDataExtension} but Chunkify Map Data option is requested, will ignore this file.`)
        } else {
          promises.push(processFile<DoodadsTranslatorOutput>(file.path, translatedOutputFile,
            async doodads => DoodadsTranslator.jsonToWar(doodads, profile.dooFormatVersion, profile.dooFormatSubversion, profile.specialDooFormatVersion, profile.editorVersion)
          ))
        }
      } else if (filename.endsWith(`.w3r${EnhancementManager.mapDataExtension}`)) {
        if (EnhancementManager.chunkifyMapData) {
          log.warn(`Detected war3map.w3r${EnhancementManager.mapDataExtension} but Chunkify Map Data option is requested, will ignore this file.`)
        } else {
          promises.push(processFile<Region[]>(file.path, translatedOutputFile,
            async regions => RegionsTranslator.jsonToWar(regions, profile.w3rFormatVersion)
          ))
        }
      } else if (filename.endsWith(`.w3c${EnhancementManager.mapDataExtension}`)) {
        if (EnhancementManager.chunkifyMapData) {
          log.warn(`Detected war3map.w3c${EnhancementManager.mapDataExtension} but Chunkify Map Data option is requested, will ignore this file.`)
        } else {
          promises.push(processFile<Camera[]>(file.path, translatedOutputFile,
            async cameras => CamerasTranslator.jsonToWar(cameras, profile.w3cFormatVersion, profile.editorVersion)
          ))
        }
      } else if (filename.endsWith(`.w3s${EnhancementManager.mapDataExtension}`)) {
        promises.push(processFile<Sound[]>(file.path, translatedOutputFile,
          async sounds => SoundsTranslator.jsonToWar(sounds, profile.w3sFormatVersion)
        ))
      } else if (filename.endsWith(`.mmp${EnhancementManager.mapDataExtension}`)) {
        promises.push(processFile<MenuMapPreviewIcon[]>(file.path, translatedOutputFile,
          async icons => MenuMapPreviewTranslator.jsonToWar(icons, profile.mmpFormatVersion)
        ))
      } else if (filename.endsWith(`.w3f${EnhancementManager.mapDataExtension}`)) {
        promises.push(processFile<CampaignInfo>(file.path, translatedOutputFile,
          async campaignInfo => CampaignInfoTranslator.jsonToWar(campaignInfo, profile.w3fFormatVersion!!)
        ))
      } else if (filename.endsWith(`.w3u${EnhancementManager.mapDataExtension}`)) {
        objectDataPromises.push(processObjectDataFile(file.path, translatedOutputFile, ObjectType.Units, profile.objectFormatVersion, EnhancementManager.mergeObjectSkinData))
      } else if (filename.endsWith(`.w3t${EnhancementManager.mapDataExtension}`)) {
        objectDataPromises.push(processObjectDataFile(file.path, translatedOutputFile, ObjectType.Items, profile.objectFormatVersion, EnhancementManager.mergeObjectSkinData))
      } else if (filename.endsWith(`.w3a${EnhancementManager.mapDataExtension}`)) {
        objectDataPromises.push(processObjectDataFile(file.path, translatedOutputFile, ObjectType.Abilities, profile.objectFormatVersion, EnhancementManager.mergeObjectSkinData))
      } else if (filename.endsWith(`.w3b${EnhancementManager.mapDataExtension}`)) {
        objectDataPromises.push(processObjectDataFile(file.path, translatedOutputFile, ObjectType.Destructables, profile.objectFormatVersion, EnhancementManager.mergeObjectSkinData))
      } else if (filename.endsWith(`.w3d${EnhancementManager.mapDataExtension}`)) {
        objectDataPromises.push(processObjectDataFile(file.path, translatedOutputFile, ObjectType.Doodads, profile.objectFormatVersion, EnhancementManager.mergeObjectSkinData))
      } else if (filename.endsWith(`.w3q${EnhancementManager.mapDataExtension}`)) {
        objectDataPromises.push(processObjectDataFile(file.path, translatedOutputFile, ObjectType.Upgrades, profile.objectFormatVersion, EnhancementManager.mergeObjectSkinData))
      } else if (filename.endsWith(`.w3h${EnhancementManager.mapDataExtension}`)) {
        objectDataPromises.push(processObjectDataFile(file.path, translatedOutputFile, ObjectType.Buffs, profile.objectFormatVersion, EnhancementManager.mergeObjectSkinData))
      } else if (filename.endsWith(`.wts${EnhancementManager.mapDataExtension}`)) {
        promises.push(processFile<Record<string, string>>(file.path, translatedOutputFile,
          async strings => StringsTranslator.jsonToWar(strings)
        ))
      } else if (filename == (`${EnhancementManager.triggersFilename}${EnhancementManager.mapDataExtension}`)) {
        if (EnhancementManager.composeTriggers) {
          log.warn(`Found triggers${EnhancementManager.mapDataExtension}, but Compose Triggers is enabled, skipping...`)
        } else {
          const [triggersPromise, triggersResolve, triggersReject] = PromiseSupplier<void>()
          promises.push(triggersPromise)
          promises.push(parseFile<MapHeader>(file.path)
            .then(triggers => exportTriggers(triggers, outputPath, profile)
              .then(triggersResolve)
              .catch(triggersReject)
            ).catch(triggersReject))
        }
      } else if (filename.endsWith(`.w3i${EnhancementManager.mapDataExtension}`)) {
        promises.push(processFile<Info>(file.path, translatedOutputFile,
          async info => InfoTranslator.jsonToWar(info, profile.w3iFormatVersion, profile.editorVersion)
        ))
      } else if (filename.endsWith(`.imp${EnhancementManager.mapDataExtension}`)) {
        if (EnhancementManager.smartImport) {
          log.warn(`Detected war3map.imp${EnhancementManager.mapDataExtension} but Smart Import option is requested, will ignore this file.`)
        } else {
          promises.push(processFile<Asset[]>(file.path, translatedOutputFile,
            async assets => AssetsTranslator.jsonToWar(assets, profile.impFormatVersion)
          ))
        }
      } else if (filename.endsWith(`.w3l${EnhancementManager.mapDataExtension}`)) {
        promises.push(processFile<MapLight>(file.path, translatedOutputFile, async mapLight => MapLightTranslator.jsonToWar(mapLight, profile.w3lFormatVersion!)))
      } else if (filename.endsWith(`.w3grp${EnhancementManager.mapDataExtension}`)) {
        promises.push(processFile<WidgetGroups>(file.path, translatedOutputFile, async widgetGroups => WidgetGroupTranslator.jsonToWar(widgetGroups, profile.w3grpFormatVersion!)))
      } else {
        promises.push(copyFileWithDirCreation(file.path, outputFile))
      }
    }

    const finalObjectDataPromise = Promise.all(objectDataPromises).then(() => {
      if (EnhancementManager.mergeObjectSkinData) {
        log.debug('Object data merge requested')
        for (const exportData of ObjectDataMerger.exportData()) {
          promises.push(exportObjectDataFile(exportData.data, exportData.type, exportData.expectedOutput, profile))
        }
      }
    });

    if (EnhancementManager.smartImport) {
      log.debug('SmartImports requested')
      const importFileOutputPath = path.join(outputPath, 'war3map.imp')
      if (importDirectoryTree != null) {
        const importedFiles = ImportComposer.composeImportRegistry(importDirectoryTree)
        promises.push(exportImportsFile(importedFiles, importFileOutputPath, profile))

        for (const [, file] of TreeIterator<DirectoryTree>(directoryTree((importDirectoryTree as DirectoryTree<Record<string, unknown>>).path, { attributes: ['type', 'extension'] }), (parent: directoryTree.DirectoryTree<Record<string, string>>) => {
          if (FileBlacklist.isDirectoryTreeBlacklisted(parent)) return
          return parent.children
        })) {
          if (FileBlacklist.isDirectoryTreeBlacklisted(file)) continue
          if (file.type === 'directory') continue
          const outputFile = path.join(outputPath, path.relative((importDirectoryTree as DirectoryTree<Record<string, string>>).path, file.path))
          promises.push(copyFileWithDirCreation(file.path, outputFile))
        }
      } else {
        promises.push(exportImportsFile([], importFileOutputPath, profile))
      }
    }

    await finalObjectDataPromise
    await Promise.all(promises)

    if (EnhancementManager.clearOutputDirectory) {
      await DeleteFilesAndFolders()
    }
  }
}