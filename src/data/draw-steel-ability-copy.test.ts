import { afterEach, describe, expect, it, vi } from 'vitest';
import { Ability } from '@/models/ability';
import { AbilityLogic } from '@/logic/ability-logic';
import { Characteristic } from '@/enums/characteristic';
import { ComplicationData } from '@/data/complication-data';
import { FactoryLogic } from '@/logic/factory-logic';
import { Feature } from '@/models/feature';
import { FeatureType } from '@/enums/feature-type';
import { HeroLogic } from '@/logic/hero-logic';
import { censor } from '@/data/classes/censor/censor';
import { life } from '@/data/domains/life';
import { oracle } from '@/data/classes/censor/oracle';
import { warriorPriest } from '@/data/kits/warrior-priest';

const findFeature = (features: Feature[], name: string): Feature | undefined => {
	for (const feature of features) {
		if (feature.name === name) {
			return feature;
		}

		let nested: Feature | undefined;
		if (feature.type === FeatureType.Choice) {
			nested = findFeature(feature.data.options.map(option => option.feature), name);
		}
		if (feature.type === FeatureType.Multiple) {
			nested = findFeature(feature.data.features, name);
		}
		if (nested) {
			return nested;
		}
	}

	return undefined;
};

const findAbility = (features: Feature[], name: string): Ability => {
	const feature = findFeature(features, name);
	if (!feature || (feature.type !== FeatureType.Ability)) {
		throw new Error(`Could not find ability feature: ${name}`);
	}
	return feature.data.ability;
};

const getTextSection = (ability: Ability, index = 0): string => {
	const section = ability.sections[index];
	if (!section || (section.type !== 'text')) {
		throw new Error(`Could not find text section for ${ability.name}`);
	}
	return section.text;
};

afterEach(() => {
	vi.restoreAllMocks();
});

describe('Draw Steel ability copy', () => {
	it.each([
		{
			characteristics: {
				[Characteristic.Might]: 3,
				[Characteristic.Agility]: 10,
				[Characteristic.Reason]: 6,
				[Characteristic.Intuition]: 5,
				[Characteristic.Presence]: 4
			},
			expected: 6
		},
		{
			characteristics: {
				[Characteristic.Might]: 8,
				[Characteristic.Agility]: 12,
				[Characteristic.Reason]: 1,
				[Characteristic.Intuition]: 2,
				[Characteristic.Presence]: 4
			},
			expected: 8
		}
	])('renders Weakening Brand damage weakness from its power-roll characteristics: $expected', ({ characteristics, expected }) => {
		const ability = findAbility(warriorPriest.features, 'Weakening Brand');
		const hero = FactoryLogic.createHero([]);
		vi.spyOn(HeroLogic, 'getCharacteristics').mockReturnValue(characteristics);

		const rendered = AbilityLogic.getTextEffect(getTextSection(ability, 1), hero, ability);

		expect(rendered).toBe(`Until the end of the target’s next turn, they have damage weakness ${expected}.`);
	});

	it('renders the corrected recovery and complication wording', () => {
		const myLifeForYours = findAbility(censor.featuresByLevel.flatMap(level => level.features), 'My Life for Yours');
		const prescientGrace = findAbility(oracle.featuresByLevel.flatMap(level => level.features), 'Prescient Grace');
		const fieryIdealBenefit = findFeature(ComplicationData.fieryIdeal.features, 'Fiery Ideal Benefit');
		const fieryIdealDrawback = findFeature(ComplicationData.fieryIdeal.features, 'Fiery Ideal Drawback');
		const revitalizingRitual = findFeature(life.featuresByLevel.flatMap(level => level.features), 'Revitalizing Ritual');

		expect(AbilityLogic.getTextEffect(getTextSection(myLifeForYours), undefined))
			.toBe('You spend a Recovery and the target regains 13 Stamina.');
		expect(AbilityLogic.getTextEffect(getTextSection(prescientGrace), undefined))
			.toBe('You can spend a Recovery to allow the target to regain 13 Stamina. The target can then take their turn immediately before the triggering enemy.');
		expect(fieryIdealBenefit?.description)
			.toBe('While you are fighting on behalf of your special purpose, whenever you obtain a tier 3 outcome with a damage-dealing ability, you deal extra 2 fire damage.');
		expect(fieryIdealDrawback?.description)
			.toBe('Whenever the Director determines that you act against your purpose or fail to live up to the high standards associated with it, you take 7 fire damage. This damage can’t be reduced in any way.');
		expect(revitalizingRitual?.description)
			.toBe('Each time you finish a respite, you can choose yourself or one ally who is also finishing a respite to gain the benefit of a divine ritual. The chosen character gains a bonus of 2 to their recovery value that lasts until you finish another respite.');
	});
});
