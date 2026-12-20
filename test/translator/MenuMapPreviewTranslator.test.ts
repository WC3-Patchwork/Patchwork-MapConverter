import { expect } from 'chai';
import { describe } from 'mocha';
import { translators } from '../../src/translator'
import { MenuMapIconType, MenuMapPreviewIcon } from '../../src/translator/data/map/MenuMapPreview';
const MenuMapPreviewTranslator = translators.MenuMapPreviewTranslator;

const testData: MenuMapPreviewIcon[] = [{
    iconType: MenuMapIconType.GOLD_MINE,
    x: 30,
    y: 30,
    color: '#ff00f00f'
}, {
    iconType: MenuMapIconType.PLAYER_START,
    x: 70,
    y: 70,
    color: '#ff00aabb'
}, {
    iconType: MenuMapIconType.HOUSE,
    x: 100,
    y: 54,
    color: '#ffdd22ee'
}, {
    iconType: MenuMapIconType.NEUTRAL,
    x: 33,
    y: 21,
    color: '#ffd33eed'
}, {
    iconType: MenuMapIconType.NEUTRAL_SMALL,
    x: 12,
    y: 79,
    color: '#ff112233'
}];

const output = MenuMapPreviewTranslator.jsonToWar(testData, 0);
const [readData, formatVersion] = MenuMapPreviewTranslator.warToJson(output);

describe('Pathing map data translation', () => {
    it('Format versions match', () => {
        expect(formatVersion).to.equal(0)
    })
    it('Pathing data IO matches', () => {
        expect(readData).to.deep.equal(testData)
    })
})