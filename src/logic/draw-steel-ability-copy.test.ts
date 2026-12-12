import { afterEach, describe, expect, it, vi } from 'vitest';
import { Ability } from '@/models/ability';
import { AbilityLogic } from '@/logic/ability-logic';
import { Characteristic } from '@/enums/characteristic';
import { ComplicationData } from '@/data/complication-data';
import { FactoryLogic } from '@/logic/factory-logic';
import { Feature } from '@/models/feature';
import { FeatureType } from '@/enums/feature-type';
import { Hero } from '@/models/hero';
import { HeroLogic } from '@/logic/hero-logic';
import { ImbuedImplementData } from '@/data/imbuements/imbued-implement-data';
import { censor } from '@/data/classes/censor/censor';
import { death } from '@/data/domains/death';
import { guardian } from '@/data/classes/beastheart/guardian';
import { hakaan } from '@/data/ancestries/hakaan';
import { life } from '@/data/domains/life';
import { oracle } from '@/data/classes/censor/oracle';
import { revenant } from '@/data/ancestries/revenant';
import { spellsword } from '@/data/kits/spellsword';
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

const findFeatureDescription = (features: Feature[], name: string): string => {
	const feature = findFeature(features, name);
	if (!feature) {
		throw new Error(`Could not find feature: ${name}`);
	}
	return feature.description;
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

		expect(rendered).toBe(`Until the end of the target's next turn, they have damage weakness ${expected}.`);
	});

	it('leaves other characteristic-choice ability text unchanged', () => {
		const ability = findAbility(spellsword.features, 'Leaping Lightning');
		const text = getTextSection(ability, 1);
		const hero = FactoryLogic.createHero([]);
		vi.spyOn(HeroLogic, 'getCharacteristics').mockReturnValue({
			[Characteristic.Might]: 3,
			[Characteristic.Agility]: 10,
			[Characteristic.Reason]: 6,
			[Characteristic.Intuition]: 5,
			[Characteristic.Presence]: 4
		});

		expect(AbilityLogic.getTextEffect(text, hero, ability)).toBe(text);
	});

	it('formats recovery-value text before Stamina for other ability IDs', () => {
		const ability = findAbility(guardian.featuresByLevel.flatMap(level => level.features), 'The Pack Defends');
		const spend = ability.sections.find(section => section.type === 'field');
		if (!spend) {
			throw new Error(`Could not find spend section for ${ability.name}`);
		}
		const hero = { class: { level: 4 } } as Hero;

		vi.spyOn(HeroLogic, 'getRecoveryValue').mockReturnValue(18);

		expect(AbilityLogic.getTextEffect(spend.effect, hero, ability))
			.toBe('You spend a Recovery without regaining Stamina, and the target regains 18 Stamina.');
		expect(AbilityLogic.getTextEffect(spend.effect, undefined, ability)).toBe(spend.effect);
	});

	it('does not rewrite monster-level formulas that are not hero-specific', () => {
		const text = 'The creature regains Stamina equal to 5 times their level.';
		const hero = FactoryLogic.createHero([]);

		expect(AbilityLogic.getTextEffect(text, hero)).toBe(text);
	});

	it.each([
		{
			level: 4,
			recoveryValue: 18,
			characteristics: {
				[Characteristic.Might]: 3,
				[Characteristic.Agility]: 10,
				[Characteristic.Reason]: 6,
				[Characteristic.Intuition]: 5,
				[Characteristic.Presence]: 4
			}
		},
		{
			level: 8,
			recoveryValue: 24,
			characteristics: {
				[Characteristic.Might]: 8,
				[Characteristic.Agility]: 12,
				[Characteristic.Reason]: 1,
				[Characteristic.Intuition]: 2,
				[Characteristic.Presence]: 4
			}
		}
	])('renders dynamic recovery, characteristic, and level values naturally at level $level', ({ level, recoveryValue, characteristics }) => {
		const myLifeForYours = findAbility(censor.featuresByLevel.flatMap(level => level.features), 'My Life for Yours');
		const prescientGrace = findAbility(oracle.featuresByLevel.flatMap(level => level.features), 'Prescient Grace');
		const fieryIdealBenefit = findFeatureDescription(ComplicationData.fieryIdeal.features, 'Fiery Ideal Benefit');
		const fieryIdealDrawback = findFeatureDescription(ComplicationData.fieryIdeal.features, 'Fiery Ideal Drawback');
		const curseOfImmortality = findFeatureDescription(ComplicationData.curseOfImmortality.features, 'Curse of Immortality Benefit');
		const doomsight = findFeatureDescription(hakaan.features, 'Doomsight');
		const toughButWithered = findFeatureDescription(revenant.features, 'Tough But Withered');
		const psionicSiphon = ImbuedImplementData.psionicSiphon.feature.description;
		const revitalizingRitual = findFeatureDescription(life.featuresByLevel.flatMap(level => level.features), 'Revitalizing Ritual');
		const reap = findAbility(death.featuresByLevel.flatMap(level => level.features), 'Reap');
		const godsPunishAndDefend = censor.abilities.find(ability => ability.name === 'The Gods Punish and Defend');
		if (!godsPunishAndDefend) {
			throw new Error('Could not find ability: The Gods Punish and Defend');
		}
		const godsPunishAndDefendText = godsPunishAndDefend.sections.find(section => section.type === 'text');
		if (!godsPunishAndDefendText) {
			throw new Error(`Could not find text section for ${godsPunishAndDefend.name}`);
		}
		const hero = { class: { level } } as Hero;

		vi.spyOn(HeroLogic, 'getRecoveryValue').mockReturnValue(recoveryValue);
		vi.spyOn(HeroLogic, 'getCharacteristics').mockReturnValue(characteristics);

		expect(getTextSection(myLifeForYours))
			.toBe('You spend a Recovery and the target regains Stamina equal to your Recovery value.');
		expect(AbilityLogic.getTextEffect(getTextSection(myLifeForYours), hero, myLifeForYours))
			.toBe(`You spend a Recovery and the target regains ${recoveryValue} Stamina.`);
		expect(getTextSection(prescientGrace))
			.toContain('regain Stamina equal to your recovery value.');
		expect(AbilityLogic.getTextEffect(getTextSection(prescientGrace), hero, prescientGrace))
			.toBe(`You can spend a Recovery to allow the target to regain ${recoveryValue} Stamina. The target can then take their turn immediately before the triggering enemy.`);
		expect(AbilityLogic.getTextEffect(godsPunishAndDefendText.text, hero, godsPunishAndDefend))
			.toBe(`You can spend a Recovery to allow yourself or one ally within 10 squares to regain ${recoveryValue} Stamina.`);
		expect(AbilityLogic.getTextEffect(getTextSection(reap), hero, reap))
			.toBe(`Until the start of your next turn, each time a target kills an enemy, they regain ${5 + characteristics[Characteristic.Intuition]} Stamina.`);
		expect(AbilityLogic.getTextEffect(curseOfImmortality, hero))
			.toContain(`regain ${recoveryValue} Stamina.`);
		expect(AbilityLogic.getTextEffect(doomsight, hero))
			.toContain(`regain ${recoveryValue} Stamina.`);
		expect(AbilityLogic.getTextEffect(toughButWithered, hero))
			.toContain(`regain ${recoveryValue} Stamina.`);
		expect(AbilityLogic.getTextEffect(psionicSiphon, hero))
			.toBe(`Once per turn when you damage one or more creatures using a magic or psionic ability and obtain a tier 3 outcome, you gain ${Math.max(...Object.values(characteristics))} Stamina, and one creature you damage takes an extra 5 damage.`);

		expect(fieryIdealBenefit)
			.toContain('extra fire damage equal to your highest characteristic score.');
		expect(AbilityLogic.getTextEffect(fieryIdealBenefit, hero))
			.toBe(`While you are fighting on behalf of your special purpose, whenever you obtain a tier 3 outcome with a damage-dealing ability, you deal extra ${Math.max(...Object.values(characteristics))} fire damage.`);
		expect(fieryIdealDrawback)
			.toContain('fire damage equal to 5 + your level.');
		expect(AbilityLogic.getTextEffect(fieryIdealDrawback, hero))
			.toBe(`Whenever the Director determines that you act against your purpose or fail to live up to the high standards associated with it, you take ${5 + level} fire damage. This damage can’t be reduced in any way.`);

		expect(revitalizingRitual)
			.toContain('bonus to their recovery value equal to your level');
		expect(AbilityLogic.getTextEffect(revitalizingRitual, hero))
			.toBe(`Each time you finish a respite, you can choose yourself or one ally who is also finishing a respite to gain the benefit of a divine ritual. The chosen character gains a bonus of ${level} to their recovery value that lasts until you finish another respite.`);
	});
});
