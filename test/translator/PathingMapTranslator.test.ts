import { expect } from 'chai';
import { describe } from 'mocha';
import { translators } from '../../src/translator'
import { PathingMap } from '../../src/translator/data/map/PathingMap';
const PathingMapTranslator = translators.PathingMapTranslator;

const testData: PathingMap = {
    sizeX: 5,
    sizeY: 5,
    walkable: [
        [true, false, true, false, true],
        [true, true, true, true, true],
        [true, false, true, false, true],
        [true, true, true, true, true],
        [true, false, true, false, true]
    ],
    flyable: [
        [true, true, true, true, true],
        [true, false, true, false, true],
        [true, true, true, true, true],
        [true, false, true, false, true],
        [true, true, true, true, true]
    ],
    buildable: [
        [true, false, true, false, true],
        [true, true, true, true, true],
        [true, false, true, false, true],
        [true, true, true, true, true],
        [true, false, true, false, true]
    ],
    blight: [
        [false, false, false, false, false],
        [false, false, false, false, false],
        [false, false, false, false, false],
        [false, false, false, false, false],
        [false, false, false, false, false]
    ],
    floatable: [
        [true, true, true, true, true],
        [true, true, true, true, true],
        [true, true, true, true, true],
        [true, true, true, true, true],
        [true, true, true, true, true]
    ],
    amphibious: [
        [false, false, false, false, false],
        [false, false, false, false, false],
        [false, false, false, false, false],
        [false, false, false, false, false],
        [false, false, false, false, false]
    ],
};

const output = PathingMapTranslator.jsonToWar(testData, 0);
const [readData, formatVersion] = PathingMapTranslator.warToJson(output);

describe('Pathing map data translation', () => {
    it('Format versions match', () => {
        expect(formatVersion).to.equal(0)
    })
    it('Pathing data IO matches', () => {
        expect(readData).to.deep.equal(testData)
    })
})