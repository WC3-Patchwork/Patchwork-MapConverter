import { integer } from "../../../wc3maptranslator/CommonInterfaces"

interface PathingMap {
    sizeX: integer
    sizeY: integer
    walkable: boolean[][]
    flyable: boolean[][]
    buildable: boolean[][]
    blight: boolean[][]
    floatable: boolean[][]
    amphibious: boolean[][]
}

export { PathingMap }