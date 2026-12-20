import { type integer } from '../../wc3maptranslator/CommonInterfaces'
import { type Region, type Camera, type Unit, type Doodad, type MapSize, SpecialDoodad, Tileset } from '../../wc3maptranslator/data'
import { type SingleDigitString, type PaddedDoubleDigitString, type BinaryDigitString, type CSVString, GeometricString } from '../ArrayStringifier'

interface TerrainData {
  tileset: Tileset
  customTileset: boolean
  tilePalette: string[]
  cliffTilePalette: string[]
  map: MapSize
}

interface TerrainChunkObjects {
  cameras: Camera[]
  regions: Region[]
  doodads: Doodad[]
  specialDoodads: SpecialDoodad[]
  units: Unit[]
}

// Offset goes to filename
interface TerrainChunk extends TerrainChunkObjects {
  sizeX: integer
  sizeY: integer
  groundTexture: PaddedDoubleDigitString[]
  groundVariation: PaddedDoubleDigitString[]
  cliffTexture: PaddedDoubleDigitString[]
  cliffVariation: PaddedDoubleDigitString[]
  cliffLevel: PaddedDoubleDigitString[]
  groundHeight: CSVString[]
  waterHeight: CSVString[]
  ramp: BinaryDigitString[]
  blight: BinaryDigitString[]
  water: BinaryDigitString[]
  boundary: SingleDigitString[]
  shadow: GeometricString[]
  pathing: {
    walkable: GeometricString[]
    flyable: GeometricString[]
    buildable: GeometricString[]
    blight: GeometricString[]
    floatable: GeometricString[]
    amphibious: GeometricString[]
  }
}

export type { TerrainData, TerrainChunkObjects, TerrainChunk }