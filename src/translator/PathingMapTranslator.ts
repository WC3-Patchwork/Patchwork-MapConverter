import { HexBuffer } from '../wc3maptranslator/HexBuffer'
import { W3Buffer } from '../wc3maptranslator/W3Buffer'
import { type integer } from '../wc3maptranslator/CommonInterfaces'
import { LoggerFactory } from '../logging/LoggerFactory'
import { PathingMap } from './data/map/PathingMap'

const log = LoggerFactory.createLogger('PathingMapTranslator')

export function jsonToWar(pathingMap: PathingMap, formatVersion: integer): Buffer {
    if (formatVersion > 0) {
        throw new Error(`Unknown file format version=${formatVersion} for pathing map file, expected 0 or less.`)
    }
    const output = new HexBuffer()
    output.addChars('MP3W')
    output.addUInt(formatVersion)

    output.addUInt(pathingMap.sizeX)
    output.addUInt(pathingMap.sizeY)

    let value;
    for (let i = pathingMap.sizeY - 1; i >= 0; i--) {
        for (let j = 0; j < pathingMap.sizeX; j++) {
            value = 0;
            // 0x01 - any - always false
            if (!(pathingMap.walkable[i] as boolean[])[j]) value |= 0x02
            if (!(pathingMap.flyable[i] as boolean[])[j]) value |= 0x04
            if (!(pathingMap.buildable[i] as boolean[])[j]) value |= 0x08
            // 0x10 - peon harvestability - always false
            if ((pathingMap.blight[i] as boolean[])[j]) value |= 0x20
            if (!(pathingMap.floatable[i] as boolean[])[j]) value |= 0x40
            if (!(pathingMap.amphibious[i] as boolean[])[j]) value |= 0x80
            output.addByte(value)
        }
    }

    return output.getBuffer()
}

export function warToJson(buffer: Buffer): [PathingMap, integer] {
    const input = new W3Buffer(buffer)
    const fileId = input.readChars(4)
    if (fileId !== 'MP3W') {
        log.warn(`Mismatched file format magic number, found '${fileId}', expected 'MP3W', will attempt parsing...`)
    }

    const formatVersion = input.readUint()
    if (formatVersion > 0) {
        log.warn(`Unknown pathing map file format version ${formatVersion} will attempt reading...`)
    } else {
        log.info(`Pathing map format version is ${formatVersion}.`)
    }

    const sizeX = input.readUint()
    const sizeY = input.readUint()

    let value: integer
    let walkable: boolean[][] = []
    let flyable: boolean[][] = []
    let buildable: boolean[][] = []
    let blight: boolean[][] = []
    let floatable: boolean[][] = []
    let amphibious: boolean[][] = []
    for (let i = sizeY - 1; i >= 0; i--) {
        walkable[i] = []
        flyable[i] = []
        buildable[i] = []
        blight[i] = []
        floatable[i] = []
        amphibious[i] = []

        for (let j = 0; j < sizeX; j++) {
            value = input.readByte();
            // 0x01 - any - always false
            (walkable[i] as boolean[])[j] = !(value & 0x02);
            (flyable[i] as boolean[])[j] = !(value & 0x04);
            (buildable[i] as boolean[])[j] = !(value & 0x08);
            // 0x10 - peon harvestability - always false
            (blight[i] as boolean[])[j] = !!(value & 0x20);
            (floatable[i] as boolean[])[j] = !(value & 0x40);
            (amphibious[i] as boolean[])[j] = !(value & 0x80);
        }
    }

    return [{
        sizeX,
        sizeY,
        walkable,
        flyable,
        buildable,
        blight,
        floatable,
        amphibious
    }, formatVersion]
}