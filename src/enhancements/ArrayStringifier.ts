import { type integer } from '../wc3maptranslator/CommonInterfaces'

type PaddedDoubleDigitString = string
type SingleDigitString = string
type BinaryDigitString = string
type CSVString = string
type GeometricString = string

const geometricStringMap = {
  0b0000: ' ', // space
  0b0001: '▘', // top-left
  0b0010: '▝', // top-right
  0b0011: '▀', // top
  0b0100: '▖', // bottom-left
  0b0101: '▌', // left
  0b0110: '▞', // diagonal
  0b0111: '▛', // not-bottom-right
  0b1000: '▗', // bottom-right
  0b1001: '▚', // reverse-diagonal
  0b1010: '▐', // right
  0b1011: '▜', // not-bottom-left
  0b1100: '▄', // bottom
  0b1101: '▙', // not-top-right
  0b1110: '▟', // not-top-left
  0b1111: '█', // full
}
const reverseGeometricStringMap = Object.entries(geometricStringMap).reduce((acc: Record<string, number>, it) => {
  acc[it[1]] = it[0] as unknown as number
  return acc
}, {});


const ArrayStringifier = {
  ConvertToPaddedDoubleDigitString: function (data: integer[]): PaddedDoubleDigitString {
    const result: string[] = []
    for (const bit of data) {
      if (bit >= 0 && bit <= 9) {
        result.push('0')
      }
      result.push(bit.toFixed(0).substring(0, 2)) // just to make sure
    }
    return result.join('')
  },

  ConvertFromPaddedDoubleDigitString: function (stringData: PaddedDoubleDigitString): integer[] {
    const result: integer[] = []
    for (let i = 0; i < stringData.length - 1; i += 2) {
      const bit = stringData.substring(i, i + 2)
      result.push(Number.parseInt(bit))
    }
    return result
  },

  ConvertToSingleDigitString: function (data: integer[]): SingleDigitString {
    const result: string[] = []
    for (const bit of data) {
      result.push(bit.toFixed(0).substring(0, 1)) // just to make sure
    }
    return result.join('')
  },

  ConvertFromSingleDigitString: function (stringData: SingleDigitString): integer[] {
    const result: integer[] = []
    for (let i = 0; i < stringData.length; i++) {
      const bit = stringData.substring(i, i + 1)
      result.push(Number.parseInt(bit))
    }
    return result
  },

  ConvertToBinaryDigitString: function (data: boolean[]): BinaryDigitString {
    const result: string[] = []
    for (const bit of data) {
      result.push(bit ? '1' : '0')
    }
    return result.join('')
  },

  ConvertFromBinaryDigitString: function (stringData: BinaryDigitString): boolean[] {
    const result: boolean[] = []
    for (let i = 0; i < stringData.length; i++) {
      const bit = stringData.substring(i, i + 1)
      result.push(bit === '1')
    }
    return result
  },

  ConvertToCSVString: function (data: unknown[]): CSVString {
    return data.join(',')
  },

  ConvertFromCSVString: function <T>(stringData: CSVString, parser: (data: string) => T): T[] {
    const result: T[] = []
    for (const data of stringData.split(',')) {
      result.push(parser(data))
    }
    return result
  },

  ConvertToGeometricString: function (dataRow1: boolean[], dataRow2: boolean[]): GeometricString {
    if (dataRow1.length % 2 || dataRow2.length % 2) {
      throw new Error(`Cannot convert to geometric string; Datarow sizes must be divisible by 2!`)
    }

    if (dataRow1.length != dataRow2.length) {
      throw new Error(`Cannot convert to geometric string; Datarows must have same column size`)
    }

    const result: string[] = []
    const size = dataRow1.length / 2
    for (let i = 0; i < size; i++) {
      let value = 0;
      if (dataRow1[2 * i]) value |= 0x01
      if (dataRow1[2 * i + 1]) value |= 0x02
      if (dataRow2[2 * i]) value |= 0x04
      if (dataRow2[2 * i + 1]) value |= 0x08
      result.push(geometricStringMap[value as 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15]);
    }

    return result.join('')
  },

  ConvertFromGeometricString: function (data: GeometricString): [boolean[], boolean[]] {
    const size = data.length
    const dataRow1: boolean[] = new Array(size*2)
    const dataRow2: boolean[] = new Array(size*2)

    let index = 0;
    let value: integer
    for (const char of data){
      value = reverseGeometricStringMap[char] as integer
      dataRow1[2*index] = !!(value & 0x01);
      dataRow1[2*index + 1] = !!(value & 0x02);
      dataRow2[2*index] = !!(value & 0x04);
      dataRow2[2*index + 1] = !!(value & 0x08);
      index++;
    }

    return [dataRow1, dataRow2]
  }

}
export { ArrayStringifier }
export type { PaddedDoubleDigitString, SingleDigitString, BinaryDigitString, CSVString, GeometricString }