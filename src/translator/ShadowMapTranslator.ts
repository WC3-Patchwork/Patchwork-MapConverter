import { HexBuffer } from '../wc3maptranslator/HexBuffer'
import { W3Buffer } from '../wc3maptranslator/W3Buffer'
import { type integer } from '../wc3maptranslator/CommonInterfaces'
import { ShadowMap } from './data/map/ShadowMap'

export function jsonToWar(shadowMap: ShadowMap, mapSizeX: integer, mapSizeY: integer): Buffer {
    const output = new HexBuffer()

    for (let i = 4 * mapSizeY - 1; i >= 0; i--) {
        for (let j = 0; j < 4 * mapSizeX; j++) {
            output.addByte(+(((shadowMap[i]) as boolean[])[j] as boolean))
        }
    }

    return output.getBuffer()
}

export function warToJson(buffer: Buffer, mapSizeX: integer, mapSizeY: integer): ShadowMap {
    const input = new W3Buffer(buffer)

    const shadowMap: ShadowMap = []
    for (let i = 4 * mapSizeY - 1; i >= 0; i--) {
        shadowMap[i] = []
        for (let j = 0; j < 4 * mapSizeX; j++) {
            (shadowMap[i] as boolean[])[j] = !!input.readByte();
        }
    }

    return shadowMap
}