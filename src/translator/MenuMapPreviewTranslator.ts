import { HexBuffer } from '../wc3maptranslator/HexBuffer'
import { W3Buffer } from '../wc3maptranslator/W3Buffer'
import { type integer } from '../wc3maptranslator/CommonInterfaces'
import { LoggerFactory } from '../logging/LoggerFactory'
import { MenuMapIconType, MenuMapPreviewIcon } from './data/map/MenuMapPreview'
import { colorBytesToHex, colorHexToBytes } from '../wc3maptranslator/Util'
import { MenuMapPreviewIconDefaults } from './default/MenuMapPreview'

const log = LoggerFactory.createLogger('MenuMapPreviewTranslator')

export function jsonToWar(previewIcons: MenuMapPreviewIcon[], formatVersion: integer): Buffer {
    if (formatVersion > 0) {
        throw new Error(`Unknown file format version=${formatVersion} for menu map preview file, expected 0 or less.`)
    }
    const output = new HexBuffer()
    output.addInt(formatVersion)
    output.addInt(previewIcons?.length ?? 0)
    previewIcons?.forEach((icon) => {
        output.addInt(((type) => {
            switch (type) {
                case MenuMapIconType.GOLD_MINE: return 0
                case MenuMapIconType.HOUSE: return 1
                case MenuMapIconType.PLAYER_START: return 2
                case MenuMapIconType.NEUTRAL: return 3
                case MenuMapIconType.NEUTRAL_SMALL: return 4
            }
        })(icon.iconType ?? MenuMapPreviewIconDefaults.iconType))
        output.addFloat(icon.x)
        output.addFloat(icon.y)
        colorHexToBytes(icon.color ?? MenuMapPreviewIconDefaults.color).forEach((it) => {
            output.addByte(it)
        })
    })

    return output.getBuffer()
}

export function warToJson(buffer: Buffer): [MenuMapPreviewIcon[], integer] {
    const input = new W3Buffer(buffer)
    const formatVersion = input.readInt()
    if (formatVersion > 0) {
        log.warn(`Unknown menu map preview file format version ${formatVersion} will attempt reading...`)
    } else {
        log.info(`Menu map preview format version is ${formatVersion}.`)
    }

    const result: MenuMapPreviewIcon[] = []
    const numIcons = input.readInt()
    for (let i = 0; i < numIcons; i++) {
        const iconType = ((value) => {
            switch (value) {
                case 0:
                    return MenuMapIconType.GOLD_MINE;
                case 1:
                    return MenuMapIconType.HOUSE;
                case 2:
                    return MenuMapIconType.PLAYER_START;
                case 3:
                    return MenuMapIconType.NEUTRAL
                case 4:
                    return MenuMapIconType.NEUTRAL_SMALL;
                default:
                    return MenuMapIconType.GOLD_MINE;
            }
        })(input.readInt())
        const x = input.readFloat()
        const y = input.readFloat()
        const color = colorBytesToHex(input.readByte(), input.readByte(), input.readByte(), input.readByte())

        result[i] = {
            iconType,
            x,
            y,
            color
        }
    }

    return [result, formatVersion]
}