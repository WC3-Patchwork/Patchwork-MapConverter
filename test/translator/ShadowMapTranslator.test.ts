import { expect } from 'chai';
import { describe } from 'mocha';
import { translators } from '../../src/translator'
import { ShadowMap } from '../../src/translator/data/map/ShadowMap';
const ShadowMapTranslator = translators.ShadowMapTranslator;

const testData: ShadowMap = [
    [true, false, true, false, true, true, false, true],
    [false, true, false, true, false, true, true, false],
    [true, false, true, false, true, true, false, true],
    [false, true, false, true, false, true, true, false],
    [true, false, true, false, true, true, false, true],
    [false, true, false, true, false, true, true, false],
    [true, false, true, false, true, true, false, true],
    [false, true, false, true, false, true, true, false]
];

const output = ShadowMapTranslator.jsonToWar(testData, 2, 2);
const readData = ShadowMapTranslator.warToJson(output, 2, 2);

describe('Pathing map data translation', () => {
    it('Pathing data IO matches', () => {
        expect(readData).to.deep.equal(testData)
    })
})