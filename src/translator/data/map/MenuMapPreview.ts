import { color, integer } from "../../../wc3maptranslator/CommonInterfaces"

enum MenuMapIconType {
    GOLD_MINE = "GOLD_MINE", 
    HOUSE = "HOUSE", 
    PLAYER_START = "PLAYER_START", 
    NEUTRAL = "NEUTRAL", 
    NEUTRAL_SMALL = "NEUTRAL_SMALL"
}

interface MenuMapPreviewIcon {
    iconType: MenuMapIconType,
    x: integer,
    y: integer,
    color: color
}

export { type MenuMapPreviewIcon as MenuMapPreviewIcon, MenuMapIconType }