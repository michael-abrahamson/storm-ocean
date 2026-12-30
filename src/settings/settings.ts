import type { ChoiceSetting, ColourSetting, NumberSetting, Setting, SwitchSetting } from './types';

/**
 * Every value of the finished game, in panel order.
 * Numbers come from Michael's choices (STATUS.md), the brief, or research/facts-*.json.
 * A help line that ends in "Guess." has no source yet and is there to be tuned.
 */

type NumberExtra = Partial<Pick<NumberSetting, 'inUse' | 'rebuild' | 'safe'>>;
type Extra = Partial<Pick<Setting, 'inUse' | 'rebuild'>>;

const live = { inUse: true } as const;

function num(id: string, name: string, def: number, range: readonly [number, number, number], unit: string, help: string, extra: NumberExtra = {}): NumberSetting {
  const [min, max, step] = range;
  return { kind: 'number', id, name, help, def, min, max, step, unit, inUse: false, ...extra };
}

function onOff(id: string, name: string, def: boolean, help: string, extra: Extra = {}): SwitchSetting {
  return { kind: 'switch', id, name, help, def, inUse: false, ...extra };
}

/** Options are written as [stored value, label]. */
function pick(id: string, name: string, def: string, options: readonly (readonly [string, string])[], help: string, extra: Extra = {}): ChoiceSetting {
  return { kind: 'choice', id, name, help, def, options: options.map(([value, label]) => ({ value, label })), inUse: false, ...extra };
}

function colour(id: string, name: string, def: string, help: string, extra: Extra = {}): ColourSetting {
  return { kind: 'colour', id, name, help, def, inUse: false, ...extra };
}

const sea: Setting[] = [
  num('sea.waveHeight', 'Storm wave height', 15.4, [0, 20, 0.1], 'm', 'Average height of the biggest third of the storm waves.', { ...live, safe: [2, 16] }),
  num('sea.wavePeriod', 'Storm wave period', 14.6, [5, 20, 0.1], 's', 'Seconds from one big wave to the next. Shorter is steeper.', { ...live, safe: [11, 17] }),
  num('sea.waveDirection', 'Storm waves come from', 240, [0, 360, 1], '°', 'Compass direction the storm waves come from.', live),
  num('sea.swellHeight', 'Second swell height', 10, [0, 10, 0.1], 'm', 'Height of the weaker waves that cross the storm waves.', { ...live, safe: [0, 7] }),
  num('sea.swellPeriod', 'Second swell period', 10, [4, 20, 0.1], 's', 'Seconds between the crossing waves.', { ...live, safe: [8, 16] }),
  num('sea.swellDirection', 'Second swell comes from', 190, [0, 360, 1], '°', 'Compass direction the crossing waves come from.', live),
  num('sea.choppiness', 'Sharp crests', 1, [0, 1.2, 0.01], '', 'How much the water bunches up into sharp crests and wide troughs. One is how real water moves.', { ...live, safe: [0.7, 1.1] }),
  num('sea.openingWave', 'Big wave of the opening', 8, [3, 14, 0.5], 'm', 'How high above calm water the wave lifts that shows you the lighthouse. Start again to see it.', { ...live, safe: [6, 10] }),
  num('sea.peakFactor', 'Wave regularity', 1, [1, 7, 0.1], '', 'Higher makes the waves more alike in length. Lower makes them more mixed.', { ...live, safe: [1, 5] }),
  num('sea.spread', 'Spread of directions', 35, [5, 90, 1], '°', 'How far the storm waves fan out from their main direction. Guess.', { ...live, safe: [20, 50] }),
  num('sea.waveSpeed', 'Wave speed', 0.99, [0.5, 1.5, 0.01], '×', 'One is true speed. Faster makes the waves look small.', { ...live, safe: [0.95, 1.05] }),
  num('sea.current', 'Current speed', 0.7, [0, 3, 0.1], 'm/s', 'How fast the whole sea carries the boat along.', { ...live, safe: [0, 1.5] }),
  num('sea.currentDirection', 'Current flows towards', 75, [0, 360, 1], '°', 'Compass direction the current pushes you.', live),
  num('sea.seed', 'Storm number', 874, [1, 9999, 1], '', 'The same number always gives exactly the same waves.', { ...live, rebuild: true }),
  num('sea.rippleStrength', 'Wind ripples', 0.8, [0, 2, 0.05], '×', 'Strength of the tiny ripples close to the camera. Guess.', live),
  num('sea.gustRipples', 'Dark gust patches', 1, [0, 2, 0.05], '×', 'How clearly you see gusts cross the water. You chose strong. Guess.', live),
  colour('sea.bodyColour', 'Water colour', '#071412', 'Colour from inside the water. You chose deep black-green.', live),
  num('sea.absorbRed', 'Red light lost', 0.34, [0, 2, 0.01], '/m', 'How fast the water swallows red light. Pure water is 0.34.', { ...live, safe: [0.3, 0.8] }),
  num('sea.absorbGreen', 'Green light lost', 0.0565, [0, 1, 0.0005], '/m', 'How fast the water swallows green light. Pure water is 0.0565.', { ...live, safe: [0.05, 0.3] }),
  num('sea.absorbBlue', 'Blue light lost', 0.0092, [0, 1, 0.0002], '/m', 'How fast the water swallows blue light. Sea water loses more than this.', { ...live, safe: [0.009, 0.4] }),
  num('sea.crestGlow', 'Glow through crests', 0.35, [0, 2, 0.05], '×', 'Green light seen through thin crests when a beam is behind them. Guess.', { ...live, safe: [0, 0.8] }),
  num('sea.reflection', 'Mirror strength, face on', 0.02, [0, 0.1, 0.001], '', 'Light reflected when you look straight down. Real water is 0.02.', { ...live, safe: [0.018, 0.025] }),
  num('sea.roughness', 'Smallest roughness', 0.08, [0.01, 0.5, 0.01], '', 'Widens the glitter where ripples are too small to draw. Guess.', live),
  num('sea.shoalStrength', 'Waves change near the cliff', 1, [0, 2, 0.05], '×', 'How much waves slow and steepen in shallow water. Guess.', { ...live, safe: [0.5, 1.3] }),
  num('sea.cliffBounce', 'Waves bounced by the cliff', 0.5, [0, 1, 0.05], '', 'Share of each wave thrown back out to sea. Guess.', { ...live, safe: [0.1, 0.7] }),
];

const foam: Setting[] = [
  num('foam.amount', 'Foam amount', 0.5, [0, 3, 0.05], '×', 'Overall amount of white water. Guess.', { ...live, safe: [0.5, 1.6] }),
  num('foam.breakPoint', 'When crests break', 0.65, [0, 1, 0.01], '', 'Lower waits for a tighter fold in the water before foam starts. Set so that about 3% of the sea is breaking.', { ...live, safe: [0.5, 0.75] }),
  num('foam.life', 'Foam lasts', 12, [1, 60, 0.5], 's', 'Seconds before foam has faded away.', { ...live, safe: [5, 20] }),
  num('foam.thickness', 'Fresh foam thickness', 0.25, [0, 1, 0.01], 'm', 'Depth of the thick foam you chose for breaking crests. Guess.', { ...live, safe: [0.05, 0.5] }),
  num('foam.brightness', 'Foam brightness', 0.75, [0, 1, 0.01], '', 'Share of light that fresh foam sends back. Guess.', { ...live, safe: [0.4, 0.8] }),
  num('foam.laceSize', 'Old foam pattern size', 2.4, [0.2, 10, 0.1], 'm', 'Width of one patch of the thin lace pattern. Guess.', live),
  num('foam.streaks', 'Wind streaks', 0.8, [0, 1, 0.05], '', 'How strongly old foam is pulled into lines along the wind. Guess.', live),
  num('foam.streakSpacing', 'Space between streaks', 18, [2, 80, 1], 'm', 'Distance between the long foam lines. Guess.', { ...live, safe: [5, 50] }),
  num('foam.drift', 'Foam pushed by wind', 0.03, [0, 0.2, 0.005], '× wind', 'Share of the wind speed that foam moves at. Guess.', { ...live, safe: [0.01, 0.05] }),
  num('foam.contact', 'Foam at the rocks', 1, [0, 3, 0.05], '×', 'Churning foam at the foot of the cliff. Guess.', live),
  num('foam.mapReach', 'Foam remembered out to', 1000, [300, 3000, 100], 'm', 'Foam is remembered inside this distance. Smaller makes it finer near you.', live),
  num('foam.sprayAmount', 'Spray amount', 3, [0, 3, 0.05], '×', 'Flying water from crests, bow and cliff. Guess.', { ...live, safe: [0.4, 1.8] }),
  num('foam.sprayDropSize', 'Spray drop size', 4.5, [0.5, 20, 0.5], 'mm', 'Size of the heavy drops that fall back. Guess.', { ...live, safe: [1, 8] }),
  num('foam.sprayStreak', 'Spray streak length', 0.014, [0, 0.1, 0.002], 's', 'How long each drop smears along its path. Guess.', { ...live, safe: [0.005, 0.04] }),
  num('foam.sprayWind', 'Spray blown by wind', 1, [0, 1, 0.05], '', 'How quickly drops take on the speed of the wind. Guess.', live),
  num('foam.mist', 'Fine spray mist', 0.4, [0, 2, 0.05], '×', 'Mist that hangs in the air after spray. Too much looks like fog. Guess.', { ...live, safe: [0, 0.8] }),
  num('foam.crestTear', 'Wind that tears crests', 13, [5, 40, 1], 'm/s', 'Wind speed at which spray starts to rip off the crests. Guess.', { ...live, safe: [11, 24] }),
  num('foam.bowSpray', 'Bow spray', 3, [0, 3, 0.05], '×', 'Spray thrown when the bow slams. Guess.', live),
  num('foam.bowSpraySpeed', 'Bow spray speed', 14, [2, 40, 1], 'm/s', 'How fast water leaves the bow in a hard slam. Guess.', { ...live, safe: [6, 22] }),
];

const storm: Setting[] = [
  num('storm.windSpeed', 'Wind speed', 30, [0, 45, 0.5], 'm/s', 'Average wind. 30 metres a second is a violent storm.', { ...live, safe: [15, 35] }),
  num('storm.windDirection', 'Wind comes from', 240, [0, 360, 1], '°', 'Compass direction the wind blows from.', live),
  num('storm.gustiness', 'Gustiness', 0.35, [0, 1, 0.01], '', 'How far gusts rise above the average wind. Guess.', { ...live, safe: [0.1, 0.5] }),
  onOff('storm.auto', 'Follow the ten-minute storm', true, 'On: the storm changes by itself. Off: your own values stay fixed.', live),
  num('storm.speed', 'Storm clock speed', 1, [0, 20, 0.1], '×', 'How fast the storm minutes pass. Zero holds the present moment.', live),
  num('storm.minute', 'Storm minute', 0, [0, 10, 0.05], 'min', 'Jump to this point in the ten-minute storm.', live),
  num('storm.gustLength', 'Gust length', 8, [1, 40, 0.5], 's', 'How long one gust lasts. Guess.', { ...live, safe: [3, 20] }),
  num('storm.gustWidth', 'Gust patch width', 120, [20, 600, 10], 'm', 'Width of each gust as it crosses the water. Guess.', live),
  num('storm.gustTravel', 'Gust travel speed', 1, [0.3, 2, 0.05], '× wind', 'Gusts move at about the average wind speed.', { ...live, safe: [0.8, 1.3] }),
  num('storm.squalls', 'Number of squalls', 3, [0, 6, 1], '', 'Walls of rain and wind during the ten minutes.', { ...live, safe: [1, 4] }),
  num('storm.squallWind', 'Wind added by a squall', 11.5, [0, 25, 0.5], 'm/s', 'How much the wind jumps in a squall. A real squall adds at least 8.', { ...live, safe: [8, 18] }),
  num('storm.squallRise', 'Squall arrives in', 10, [2, 120, 1], 's', 'Seconds for the wind to climb. Guess.', { ...live, safe: [10, 60] }),
  num('storm.squallLength', 'Squall length', 50, [10, 240, 5], 's', 'How long each squall lasts. Real ones last minutes, ours is shorter. Guess.', live),
  num('storm.lightningCount', 'Strikes in ten minutes', 1, [0, 20, 1], '', 'You chose one rare strike. Zero turns lightning off.', { ...live, safe: [0, 3] }),
  num('storm.lightningDistance', 'Strike distance', 9, [1, 30, 0.5], 'km', 'Thunder arrives three seconds later for each kilometre. Guess.', { ...live, safe: [4, 20] }),
  num('storm.lightningPower', 'Lightning brightness', 1, [0, 4, 0.05], '×', 'Too bright makes the lighthouse look weak. Guess.', { ...live, safe: [0.2, 1.5] }),
  num('storm.seed', 'Gust pattern number', 1, [1, 9999, 1], '', 'The same number always gives the same gusts.', live),
  num('storm.openingLength', 'Thunderstorm at the start', 40, [0, 120, 1], 's', 'The storm opens with thunder and heavy rain for this long. Zero starts without it.', live),
  num('storm.clearingLength', 'Sky opens slowly in', 34, [2, 90, 1], 's', 'After the thunderstorm the rain gets thinner and the clouds break up over this many seconds.', live),
];

const clouds: Setting[] = [
  pick('clouds.method', 'Cloud method', 'volume', [['volume', 'Real depth (chosen)'], ['sheets', 'Flat moving sheets']], 'Real depth took 0.87 ms in our test. Sheets are the fallback.', { ...live, rebuild: true }),
  num('clouds.cover', 'Cloud cover', 0.5, [0, 1, 0.01], '', 'Share of the sky that is cloud when the storm clock is off.', { ...live, safe: [0.3, 1] }),
  num('clouds.base', 'Cloud base height', 700, [100, 3000, 50], 'm', 'Height of the bottom of the clouds. Guess.', { ...live, safe: [370, 2000] }),
  num('clouds.thickness', 'Cloud thickness', 1500, [100, 6000, 50], 'm', 'From the bottom to the top of the clouds. Guess.', { ...live, safe: [500, 4000] }),
  num('clouds.speed', 'Cloud speed', 25, [0, 60, 1], 'm/s', 'How fast the clouds move. Guess.', { ...live, safe: [15, 40] }),
  num('clouds.density', 'Cloud density', 1, [0.1, 3, 0.05], '×', 'How solid the clouds look and how much moon they hide. Guess.', live),
  num('clouds.size', 'Cloud size', 3.5, [0.5, 15, 0.1], 'km', 'Width of the main cloud shapes. Guess.', live),
  num('clouds.ragged', 'Ragged edges', 0.6, [0, 1, 0.05], '', 'How torn the cloud edges are. Guess.', live),
  num('clouds.edgeLight', 'Bright cloud edges', 0.7, [0, 1, 0.05], '', 'Light at the rim of clouds in front of the moon. Guess.', { ...live, safe: [0.3, 0.9] }),
  num('clouds.shadow', 'Moon shadows on the sea', 1, [0, 1, 0.05], '', 'How dark the moving cloud shadows are on the sea.', { ...live, safe: [0.8, 1] }),
  num('clouds.shelf', 'Squall shelf cloud', 1, [0, 2, 0.05], '×', 'Dark shelf of cloud in front of each squall. Guess.', live),
  num('clouds.steps', 'Cloud steps', 48, [12, 128, 4], '', 'More steps give smoother clouds and cost more time. Guess.', live),
  num('clouds.updateFrames', 'Rebuilt over', 8, [1, 16, 1], 'frames', 'Spreads cloud work over several frames. More is faster but may smear. Guess.', { ...live, rebuild: true }),
];

const moon: Setting[] = [
  num('moon.bearing', 'Moon direction', 280, [0, 360, 1], '°', 'Compass direction of the moon. The true December moon is at 280.', { ...live, safe: [265, 295] }),
  num('moon.height', 'Moon height', 20, [0, 90, 0.5], '°', 'Height above the horizon. Above 25 it leaves the normal view.', { ...live, safe: [10, 25] }),
  num('moon.strength', 'Moonlight', 0.3, [0, 3, 0.01], '×', 'Brightness of the moon next to the lamps. You chose a weak moon.', { ...live, safe: [0.1, 0.6] }),
  num('moon.size', 'Moon size', 0.52, [0.2, 3, 0.01], '°', 'Width of the moon in the sky. The real one is about half a degree.', { ...live, safe: [0.49, 0.57], rebuild: true }),
  num('moon.discBrightness', 'Moon face brightness', 1, [0.1, 4, 0.05], '×', 'Brightness of the moon itself, not the light it gives. Guess.', live),
  num('moon.kelvin', 'Moonlight colour', 4100, [2500, 9000, 50], 'K', 'Lower is warmer. High values look like fake blue night. Guess.', { ...live, safe: [3800, 5500] }),
  num('moon.halo', 'Halo in thin cloud', 0.4, [0, 2, 0.05], '×', 'Soft ring of light round the moon. Guess.', { ...live, safe: [0, 0.8] }),
  num('moon.skyLight', 'Light from the sky', 1, [0, 4, 0.05], '×', 'Soft light from the whole sky that fills the shadows. Guess.', { ...live, safe: [0.5, 2] }),
  num('moon.stars', 'Stars', 0.3, [0, 2, 0.05], '×', 'Few stars show next to a full moon. Guess.', { ...live, safe: [0, 0.5] }),
  num('moon.shadowDark', 'Moon shadow darkness', 1, [0, 1, 0.05], '', 'One is a true shadow. Lower makes shadows weaker.', { ...live, safe: [0.9, 1] }),
];

const rain: Setting[] = [
  num('rain.visibility', 'How far you can see', 2050, [100, 10000, 50], 'm', 'Distance at which mist hides things.', { ...live, safe: [500, 5000] }),
  num('rain.amount', 'Rain', 3, [0, 3, 0.05], '×', 'How much rain falls when the storm clock is off.', { ...live, safe: [0, 2.8] }),
  num('rain.squallRate', 'Rain in a squall', 45, [0, 120, 1], 'mm/h', 'Heaviest rain at the front of a squall. Guess.', { ...live, safe: [10, 55] }),
  num('rain.dropSize', 'Raindrop size', 2, [0.5, 6, 0.1], 'mm', 'Bigger drops fall faster and look heavier.', { ...live, safe: [0.5, 5] }),
  num('rain.fallSpeed', 'Rain falls at', 6.5, [1, 12, 0.1], 'm/s', 'A 2 mm drop falls at 6.5 metres a second.', { ...live, safe: [2, 9] }),
  num('rain.streak', 'Rain streak length', 0.02, [0, 0.08, 0.002], 's', 'How long each drop smears along its path. Guess.', { ...live, safe: [0.005, 0.04] }),
  num('rain.nearCount', 'Raindrops near you', 60000, [0, 60000, 1000], '', 'Drops drawn around the camera. Guess.', { ...live, rebuild: true }),
  num('rain.curtain', 'Far rain curtain', 1, [0, 2, 0.05], '×', 'How dark the far wall of rain looks before it arrives. Guess.', live),
  num('rain.rings', 'Rings on the water', 1, [0, 2, 0.05], '×', 'Small rings where rain hits the sea near you. Guess.', live),
  num('rain.deckSplash', 'Splashes on deck', 1, [0, 2, 0.05], '×', 'Tiny splashes where rain hits the boat. Guess.', live),
  num('rain.mistHeight', 'Mist height', 60, [5, 500, 5], 'm', 'Mist is thickest near the water and thins out by this height. Guess.', { ...live, safe: [20, 200] }),
  num('rain.mistPatches', 'Patchy mist', 0.4, [0, 1, 0.05], '', 'Zero is even mist. One is thick and thin patches. Guess.', live),
  num('rain.mistScatter', 'Mist lights up towards you', 0.75, [0, 0.95, 0.01], '', 'Higher makes a beam brighter when it points at you. Guess.', { ...live, safe: [0.6, 0.9] }),
  num('rain.squallVisibility', 'Sight in a squall', 700, [100, 3000, 50], 'm', 'How far you can see when the squall is on you.', { ...live, safe: [400, 1500] }),
  num('rain.openingVisibility', 'Sight in the thunderstorm', 210, [100, 1500, 10], 'm', 'How far you can see in the heavy rain at the start. It hides the lighthouse until the sky opens. Guess.', { ...live, safe: [200, 400] }),
];

const lighthouse: Setting[] = [
  num('lighthouse.flashTurn', 'One full turn', 20, [2, 60, 0.5], 's', 'Seconds for the lamp to turn once. Galley Head repeats every 20.', { ...live, safe: [10, 40] }),
  num('lighthouse.beamStrength', 'Beam brightness', 2, [0, 10, 0.05], '×', 'How bright the beams are next to the moon and lamps.', { ...live, safe: [0.5, 4] }),
  num('lighthouse.lodNear', 'Finest model up to', 130, [20, 1000, 5], 'm', 'Past this distance a lighter tower model is used.', live),
  num('lighthouse.lodFar', 'Middle model up to', 420, [50, 3000, 10], 'm', 'Past this distance the simplest tower model is used.', live),
  num('lighthouse.beams', 'Number of beams', 5, [1, 8, 1], '', 'Five, like the five flashes of the real Galley Head.', { ...live, rebuild: true, safe: [4, 5] }),
  num('lighthouse.flashGap', 'Time between flashes', 2.5, [0.5, 10, 0.1], 's', 'The flashes come in one group, then it stays dark until the next turn. Guess.', { ...live, rebuild: true, safe: [1.5, 3] }),
  num('lighthouse.beamWidth', 'Beam width, sideways', 1.5, [0.2, 10, 0.1], '°', 'Real lighthouse beams are about 1.5 degrees wide.', { ...live, safe: [1, 3] }),
  num('lighthouse.beamTall', 'Beam height, up and down', 12, [0.5, 40, 0.5], '°', 'You chose a tall beam that sweeps the sea and deck. Real ones are 1.5. Guess.', { ...live, safe: [1.5, 20] }),
  num('lighthouse.beamTilt', 'Beam points down by', 3, [-5, 20, 0.5], '°', 'Tilts the beam towards the sea. Guess.', { ...live, safe: [0, 8] }),
  num('lighthouse.kelvin', 'Beam colour', 5000, [2500, 8000, 50], 'K', 'Lower is warmer. Guess.', { ...live, safe: [3000, 6500] }),
  num('lighthouse.airGlow', 'Beam seen in the air', 1, [0, 4, 0.05], '×', 'How clearly the beam shows in rain and mist. Guess.', { ...live, safe: [0.4, 1.8] }),
  num('lighthouse.lensGlow', 'Lens glow', 1, [0, 4, 0.05], '×', 'Brightness of the glass lens when it faces you. Guess.', live),
  num('lighthouse.lanternLight', 'Light in the lantern room', 0.2, [0, 2, 0.05], '×', 'Small glow inside the top of the tower. Guess.', live),
  num('lighthouse.beamSteps', 'Beam steps', 32, [8, 96, 4], '', 'More steps give smoother beams and cost more time. Guess.', live),
  onOff('lighthouse.beamShadows', 'Things block the beam', true, 'The cliff, tower and boat cut dark gaps in the beam.', live),
];

const boat: Setting[] = [
  num('boat.enginePower', 'Engine power', 3, [0, 3, 0.05], '×', 'One gives about 10 knots in calm water.', { ...live, safe: [0.5, 1.5] }),
  num('boat.rudderAuthority', 'Steering strength', 1, [0, 3, 0.05], '×', 'How strongly the rudder turns the boat.', { ...live, safe: [0.5, 1.6] }),
  num('boat.rollDamping', 'Roll damping', 1, [0.1, 5, 0.05], '×', 'Higher stops the side-to-side rolling sooner.', { ...live, safe: [0.5, 2] }),
  num('boat.mass', 'Boat weight', 242, [80, 600, 1], 't', 'Our hull shape floats right at 242 tonnes.', { ...live, safe: [200, 290] }),
  num('boat.heaveResponse', 'Rise and fall', 1, [0.2, 3, 0.05], '×', 'How strongly the water lifts and drops the boat.', { ...live, safe: [0.7, 1.4] }),
  num('boat.balanceHeight', 'Balance point height', 0.25, [-2, 2, 0.05], 'm', 'Centre of weight above the waterline. At 0.25 she rolls in 6 to 7 seconds. Too high and she tips over.', { ...live, safe: [-0.4, 0.5] }),
  num('boat.pitchDamping', 'Pitch damping', 1, [0.1, 5, 0.05], '×', 'Higher stops the bow nodding sooner. Guess.', { ...live, safe: [0.5, 2] }),
  num('boat.drag', 'Water drag', 1, [0.1, 4, 0.05], '×', 'How hard the water holds the hull back. Guess.', { ...live, safe: [0.7, 1.5] }),
  num('boat.sideDrag', 'Grip against sliding', 1, [0.1, 4, 0.05], '×', 'Low values let her slide sideways as if on ice. Guess.', { ...live, safe: [0.7, 2] }),
  num('boat.slam', 'Slam force', 1, [0, 3, 0.05], '×', 'Hit when the hull lands hard on the water. Guess.', { ...live, safe: [0.5, 1.6] }),
  num('boat.windPush', 'Wind push', 1, [0, 3, 0.05], '×', 'How hard the wind leans on the boat. Guess.', { ...live, safe: [0.5, 1.5] }),
  num('boat.throttleTime', 'Engine answers in', 4, [0.5, 15, 0.5], 's', 'Seconds from stop to full engine. Guess.', { ...live, safe: [2, 8] }),
  num('boat.rudderTime', 'Rudder turns in', 6, [0.5, 20, 0.5], 's', 'Seconds to move the rudder from side to side. Guess.', { ...live, safe: [4, 14] }),
  num('boat.rudderAngle', 'Largest rudder angle', 35, [10, 60, 1], '°', 'How far the rudder can turn each way. Guess.', { ...live, safe: [30, 45] }),
  num('boat.shortWaves', 'Ignore waves shorter than', 8, [8, 60, 1], 'm', 'Small waves do not move the hull. Below 8 m they are only 25 cm high.', { ...live, safe: [8, 20] }),
  num('boat.deckWater', 'Weight of water on deck', 1, [0, 3, 0.05], '×', 'Water on deck makes her heavy and slow. Guess.', { ...live, safe: [0.5, 1.5] }),
  num('boat.drainTime', 'Deck drains in', 6, [1, 40, 1], 's', 'Seconds for a wave on deck to run off. Guess.', { ...live, safe: [3, 15] }),
  num('boat.wake', 'Wake', 1, [0, 3, 0.05], '×', 'Height and foam of the bow wave and the trail behind. Guess.', { ...live, safe: [0.6, 1.5] }),
  num('boat.damage', 'Damage from hits', 1, [0, 3, 0.05], '×', 'Zero makes the boat impossible to break. Guess.', live),
  num('boat.hardHit', 'A hit that sinks her', 4, [1, 12, 0.1], 'm/s', 'Hitting rock faster than this ends the trip. Guess.', { ...live, safe: [2.5, 6] }),
];

const boatLook: Setting[] = [
  num('boatLook.lampPower', 'Deck lamp brightness', 1, [0, 4, 0.05], '×', 'All warm lamps together. You chose strong lamps.', { ...live, safe: [0.4, 1.8] }),
  num('boatLook.lodNear', 'Finest model up to', 40, [5, 300, 1], 'm', 'Past this distance a lighter boat model is used.', live),
  num('boatLook.lodFar', 'Middle model up to', 120, [20, 1000, 5], 'm', 'Past this distance the simplest boat model is used.', live),
  num('boatLook.lampKelvin', 'Deck lamp colour', 2700, [1800, 7000, 50], 'K', 'You chose warm amber, 2700. White work lights are about 5500.', { ...live, safe: [2400, 5700] }),
  num('boatLook.wheelhouseGlow', 'Wheelhouse glow', 0.4, [0, 3, 0.05], '×', 'Dim light behind the windows. Guess.', { ...live, safe: [0.1, 1] }),
  num('boatLook.navLights', 'Red, green and white lights', 1, [0, 5, 0.05], '×', 'The small lights every boat must show. Guess.', { ...live, safe: [0.5, 2] }),
  colour('boatLook.hullColour', 'Hull paint', '#2c5673', 'The blue paint on the steel plates. Guess.', live),
  num('boatLook.rust', 'Rust', 1, [0, 2, 0.05], '×', 'How much rust shows, with old pale paint left on it. Guess.', live),
  num('boatLook.chips', 'Chipped paint', 1, [0, 2, 0.05], '×', 'Paint worn away on edges. Guess.', live),
  num('boatLook.salt', 'Salt marks', 0.6, [0, 2, 0.05], '×', 'Pale dry marks left by spray. Guess.', live),
  num('boatLook.wetness', 'Wet surfaces', 0.9, [0, 1, 0.01], '', 'How dark and shiny the boat is. Guess.', { ...live, safe: [0.7, 1] }),
  num('boatLook.dryTime', 'Water runs off in', 25, [2, 180, 1], 's', 'Seconds before a soaked wall stops running. Guess.', live),
  num('boatLook.glassDrops', 'Drops on the windows', 1, [0, 2, 0.05], '×', 'Rain and spray on the wheelhouse glass. Guess.', live),
  num('boatLook.wiperSpeed', 'Wiper speed', 45, [0, 90, 1], '/min', 'Wiper strokes in a minute. Guess.', { ...live, safe: [30, 70] }),
  num('boatLook.ropeSwing', 'Ropes and nets move', 1, [0, 3, 0.05], '×', 'How much loose rope and net swing in the wind. Guess.', { ...live, safe: [0.4, 1.6] }),
  num('boatLook.smoke', 'Exhaust smoke', 0.5, [0, 2, 0.05], '×', 'Smoke from the funnel, torn away by the wind. Guess.', live),
];

const cliff: Setting[] = [
  num('cliff.lodNear', 'Finest rock up to', 250, [30, 1500, 10], 'm', 'Past this distance a lighter cliff model is used.', live),
  num('cliff.lodFar', 'Middle rock up to', 600, [100, 4000, 10], 'm', 'Past this distance the simplest cliff model is used.', live),
  num('cliff.displacement', 'Rock depth close up', 0.25, [0, 1, 0.01], 'm', 'How far cracks and ledges really stick out. Guess.', { ...live, safe: [0, 0.5], rebuild: true }),
  num('cliff.textureSize', 'Rock pattern size', 2.4, [0.5, 12, 0.1], 'm', 'Real width of one rock picture. The scan is 2.4 metres wide.', { ...live, safe: [1.8, 4] }),
  num('cliff.brightness', 'Rock brightness', 1, [0.2, 3, 0.05], '×', 'How pale the dry rock is. Guess.', { ...live, safe: [0.7, 1.4] }),
  num('cliff.wetHeight', 'Wet up to', 25, [0, 70, 1], 'm', 'Height the waves keep dark and shiny. Guess.', { ...live, safe: [12, 40] }),
  num('cliff.weedHeight', 'Seaweed up to', 4, [0, 20, 0.5], 'm', 'Height of the seaweed band above the sea. Guess.', { ...live, safe: [2, 7] }),
  num('cliff.grass', 'Grass on top', 1, [0, 2, 0.05], '×', 'How much grass grows on the cliff top. Guess.', live),
  num('cliff.grassHeight', 'Grass length', 0.2, [0.02, 1, 0.01], 'm', 'Length of the grass blades. Guess.', { ...live, safe: [0.05, 0.5], rebuild: true }),
  num('cliff.splashHeight', 'Splash height', 40, [0, 120, 1], 'm', 'How high the biggest waves shoot up the rock. Guess.', { ...live, safe: [15, 70] }),
  num('cliff.splashAmount', 'Splash amount', 1, [0, 3, 0.05], '×', 'How much water goes up with each hit. Guess.', live),
  num('cliff.runoff', 'Water pours back for', 6, [0, 30, 0.5], 's', 'Seconds of white water running down after each hit.', { ...live, safe: [3, 12] }),
  num('cliff.boulders', 'Loose boulders', 140, [0, 600, 10], '', 'Rocks at the foot of the cliff. Guess.', { ...live, rebuild: true }),
];

const birds: Setting[] = [
  num('birds.count', 'Most gulls near the boat', 4, [0, 40, 1], '', 'You chose up to four. They come and go, and often none is there.', { ...live, safe: [0, 12] }),
  num('birds.fulmars', 'Fulmars at the cliff', 12, [0, 60, 1], '', 'Some fly, some sit on ledges. You see them when a beam passes. Guess.', { ...live, safe: [0, 20] }),
  num('birds.lodNear', 'Finest bird up to', 40, [5, 300, 1], 'm', 'Past this distance a lighter bird model is used.', live),
  num('birds.lodFar', 'Middle bird up to', 150, [20, 1000, 5], 'm', 'Past this distance the simplest bird is used.', live),
  num('birds.gullSpeed', 'Gull flying speed', 13.4, [5, 30, 0.1], 'm/s', 'Speed through the air, measured on real herring gulls.', { ...live, safe: [10, 18] }),
  num('birds.fulmarSpeed', 'Fulmar flying speed', 12, [5, 30, 0.1], 'm/s', 'Speed through the air, measured on gliding fulmars.', { ...live, safe: [7, 20] }),
  num('birds.flapRate', 'Fulmar wing beats', 4.9, [1, 10, 0.1], '/s', 'Worked out from the size of the bird, not measured. Guess.', { ...live, safe: [4, 6] }),
  num('birds.glide', 'Time spent gliding', 0.85, [0, 1, 0.01], '', 'Sea birds glide more as the wind grows. Guess.', { ...live, safe: [0.7, 0.97] }),
  num('birds.gustReact', 'Pushed by gusts', 1, [0, 3, 0.05], '×', 'How far a gust throws a bird about. Guess.', { ...live, safe: [0.5, 1.8] }),
  num('birds.gullDistance', 'Gulls keep away by', 18, [3, 100, 1], 'm', 'Usual distance from the boat. Guess.', { ...live, safe: [8, 40] }),
  num('birds.onLedges', 'Fulmars sitting down', 0.4, [0, 1, 0.05], '', 'Share of the fulmars resting on ledges. Guess.', live),
];

const sound: Setting[] = [
  num('sound.master', 'Overall loudness', 0.8, [0, 1, 0.01], '', 'Loudness of everything. Guess.', live),
  pick('sound.output', 'Listening on', 'headphones', [['headphones', 'Headphones (chosen)'], ['speakers', 'Speakers']], 'Headphones place each sound around your head.', live),
  pick('sound.mood', 'Mood of the mix', 'filmic', [['true', 'True to life'], ['filmic', 'Filmic (chosen)'], ['close', 'Close and frightening']], 'Filmic: more deep sound, a bigger cliff, and a short dip before big hits.', live),
  num('sound.sea', 'Open sea', 0, [-40, 12, 0.5], 'dB', 'Deep rumble, swell and hiss of foam. Guess.', live),
  num('sound.breakers', 'Breaking crests', 0, [-40, 12, 0.5], 'dB', 'Crests that tear and fall near you. Guess.', live),
  num('sound.hull', 'Waves on the boat', 0, [-40, 12, 0.5], 'dB', 'Bow slams, side slaps and water on deck. Guess.', live),
  num('sound.cliff', 'Waves on the cliff', 0, [-40, 12, 0.5], 'dB', 'The far thump, crack and falling water. Guess.', live),
  num('sound.wind', 'Wind', 0, [-40, 12, 0.5], 'dB', 'Low roar, gusts and howl. Guess.', live),
  num('sound.rigging', 'Whistling wires', -6, [-40, 12, 0.5], 'dB', 'The scream of wind in the stays. Guess.', live),
  num('sound.stayThickness', 'Wire thickness', 16, [4, 44, 1], 'mm', 'Thinner wires whistle higher. 16 mm wire gives 325 Hz at 26 m/s. Guess.', { ...live, safe: [12, 20] }),
  num('sound.windGrowth', 'Wind grows louder', 15.5, [0, 30, 0.5], 'dB', 'Extra loudness each time the wind speed doubles.', { ...live, safe: [12, 18] }),
  num('sound.rain', 'Rain', -3, [-40, 12, 0.5], 'dB', 'Rain on sea, steel, glass and coat. Guess.', live),
  num('sound.engine', 'Engine', -3, [-40, 12, 0.5], 'dB', 'Diesel engine and propeller. Guess.', live),
  num('sound.engineTop', 'Engine top speed', 1800, [600, 3000, 10], 'rpm', 'Real boats of this size run at up to 1800.', { ...live, safe: [1500, 2100] }),
  num('sound.creaks', 'Creaks and loose gear', -4, [-40, 12, 0.5], 'dB', 'Hull groans, chains and rattles. Guess.', live),
  num('sound.birds', 'Birds', -8, [-40, 12, 0.5], 'dB', 'Calls of one gull near the boat. Guess.', live),
  num('sound.thunder', 'Thunder', -4, [-40, 12, 0.5], 'dB', 'One long, far roll. Guess.', live),
  num('sound.lightHum', 'Lighthouse hum', -18, [-40, 12, 0.5], 'dB', 'A very quiet hum, only heard close to the tower. Guess.', live),
  num('sound.speed', 'Speed of sound', 340, [100, 1000, 5], 'm/s', 'A crash 340 metres away is heard one second later.', { ...live, safe: [325, 345] }),
  num('sound.airDulling', 'Distance dulls sound', 1, [0, 3, 0.05], '×', 'Air takes away the high notes of far sounds.', { ...live, safe: [0.7, 1.5] }),
  num('sound.echo', 'Cliff echo', 0.5, [0, 1, 0.01], '', 'Echo that grows as you near the rock. Guess.', { ...live, safe: [0.2, 0.8] }),
  num('sound.troughQuiet', 'Quiet in a trough', 8, [0, 24, 0.5], 'dB', 'How much wave walls hush the wind and far sounds. Guess.', { ...live, safe: [3, 14] }),
  num('sound.wheelhouseQuiet', 'Quiet indoors', 18, [0, 40, 1], 'dB', 'How much the closed wheelhouse blocks the storm. Guess.', { ...live, safe: [10, 28] }),
  num('sound.repeatGap', 'No repeat within', 30, [0, 120, 1], 's', 'The same impact recording is not played again in this time.', { ...live, safe: [30, 120] }),
  num('sound.voices', 'Sounds at once', 32, [8, 96, 1], '', 'The quietest sounds are dropped above this number. Guess.', live),
];

const camera: Setting[] = [
  num('camera.fov', 'View angle', 36, [15, 100, 1], '°', 'How much you see from top to bottom. Smaller is zoomed in.', { ...live, safe: [20, 55] }),
  num('camera.distance', 'Distance behind the boat', 59, [6, 120, 0.5], 'm', 'How far back the chase camera stays. Guess.', { ...live, safe: [16, 60] }),
  num('camera.height', 'Camera height', 24, [1, 60, 0.5], 'm', 'Height of the chase camera above the boat. Guess.', { ...live, safe: [4, 25] }),
  num('camera.weight', 'Camera weight', 0.6, [0, 1, 0.01], '', 'Higher follows later and more smoothly. Guess.', { ...live, safe: [0.3, 0.85] }),
  num('camera.shake', 'Camera shake', 0.2, [0, 1, 0.01], '', 'Small moves in slams and gusts. You chose a natural eye, so keep it low. Guess.', { ...live, safe: [0, 0.35] }),
  num('camera.horizon', 'Keep the horizon level', 0.85, [0, 1, 0.01], '', 'One is always level. Zero rolls with the boat. Guess.', { ...live, safe: [0.6, 1] }),
  num('camera.clearance', 'Stay above the water by', 1.2, [0, 10, 0.1], 'm', 'The camera is lifted so it never goes under. Guess.', { ...live, safe: [0.5, 4] }),
  num('camera.lensDrops', 'Water drops on the camera', 1, [0, 2, 0.05], '×', 'Drops on the glass in the thunderstorm at the start. They dry when the rain stops. Guess.', live),
  num('camera.mouseSpeed', 'Mouse look speed', 1, [0.1, 4, 0.05], '×', 'How far the view turns as you move the mouse. Guess.', live),
  num('camera.zoomSpeed', 'Wheel zoom speed', 1, [0.1, 4, 0.05], '×', 'How fast the mouse wheel zooms. Guess.', live),
];

const image: Setting[] = [
  num('image.exposure', 'Brightness', 0.5, [0.1, 5, 0.01], '×', 'Brightness of the whole picture. You chose half.', { ...live, safe: [0.5, 2] }),
  onOff('image.greyDaylight', 'Plain grey daylight', false, 'On: even light to judge shapes. Off: the storm night.', live),
  pick('image.toneCurve', 'Tone curve', 'neutral', [['agx', 'AgX'], ['aces', 'ACES'], ['neutral', 'Neutral']], 'How very bright light is fitted to your screen. You chose Neutral.', live),
  num('image.contrast', 'Contrast', 1, [0.5, 2, 0.01], '×', 'Difference between dark and bright parts. Guess.', { ...live, safe: [0.85, 1.2] }),
  num('image.saturation', 'Colour strength', 0.9, [0, 2, 0.01], '×', 'The eye sees little colour at night. Guess.', { ...live, safe: [0.6, 1.1] }),
  num('image.adaptSpeed', 'Eye adjusts in', 6, [0.5, 60, 0.5], 's', 'Slow changes stop the beam from making the picture pulse. Guess.', { ...live, safe: [3, 20] }),
  num('image.adaptRange', 'Eye adjusts by at most', 1, [0, 4, 0.1], 'stops', 'One stop is twice as bright or half as bright. Guess.', { ...live, safe: [0, 1.5] }),
  num('image.bloom', 'Glow on lamps and moon', 0.15, [0, 1, 0.01], '', 'Small glow round very bright things. Guess.', { ...live, safe: [0, 0.3] }),
  num('image.grain', 'Film grain', 0, [0, 1, 0.01], '', 'Fine moving noise. You chose a natural eye, so it starts at none.', { ...live, safe: [0, 0.25] }),
  num('image.motionBlur', 'Motion blur', 0, [0, 1, 0.01], '', 'Smears fast movement. You chose a natural eye, so it starts at none.', { ...live, safe: [0, 0.5] }),
  num('image.cornerShade', 'Soft dark in corners', 0.6, [0, 1, 0.05], '', 'Darkness in cracks, corners and under things. Baked into the models, so it costs nothing. Guess.', { ...live, safe: [0.3, 0.8] }),
];

const quality: Setting[] = [
  num('quality.renderScale', 'Drawing size', 1.5, [0.3, 1.5, 0.05], '×', 'Lower draws fewer dots and runs faster.', { ...live, safe: [0.5, 1] }),
  num('quality.seaRings', 'Rings of sea detail', 10, [6, 11, 1], '', 'Each ring reaches twice as far. Ten reach about 20 kilometres.', live),
  num('quality.sprayMax', 'Most spray drops', 20000, [0, 100000, 1000], '', 'Upper limit for live spray. Guess.', { ...live, rebuild: true, safe: [5000, 40000] }),
  onOff('quality.showLodColours', 'Show detail levels', false, 'Colours each model by the version in use.', live),
  onOff('quality.freeze', 'Freeze time', false, 'Stops the sea and the boat so you can look around.', live),
  num('quality.lodBias', 'Detail distance', 1, [0.25, 4, 0.05], '×', 'Higher keeps fine models for longer and costs more.', { ...live, safe: [0.5, 2] }),
  pick('quality.antialias', 'Smooth edges', 'traa', [['traa', 'From past frames'], ['off', 'Off']], 'Removes jagged edges and shimmer.', { ...live, rebuild: true }),
  num('quality.beamScale', 'Beam and mist size', 0.5, [0.25, 1, 0.25], '×', 'Lit mist and beams are drawn smaller and enlarged to save time.', { ...live, rebuild: true }),
  num('quality.cloudScale', 'Cloud size drawn', 0.25, [0.125, 1, 0.125], '×', 'Clouds are drawn at a quarter size and rebuilt.', { ...live, rebuild: true }),
  num('quality.shadowSize', 'Shadow sharpness', 2048, [512, 4096, 512], 'dots', 'Size of the moon shadow picture of the boat. Guess.', { ...live, rebuild: true }),
  onOff('quality.reflections', 'Boat and cliff in the water', true, 'Costs about 1.3 ms. This is the first thing to give up.', { ...live, rebuild: true }),
  num('quality.textureLimit', 'Graphics memory limit', 2048, [256, 5000, 64], 'MB', 'The performance view turns red above this.', { ...live, safe: [512, 3000] }),
  num('quality.lodFade', 'Fade between versions', 0.5, [0, 2, 0.05], 's', 'Dotted fade that hides a change of model. Guess.', { ...live, safe: [0.2, 1] }),
];

export interface SettingGroup {
  /** The part of an id before the dot. */
  id: string;
  name: string;
}

export const GROUPS: readonly SettingGroup[] = [
  { id: 'sea', name: 'Sea' },
  { id: 'foam', name: 'Foam and spray' },
  { id: 'storm', name: 'Storm and wind' },
  { id: 'clouds', name: 'Clouds' },
  { id: 'moon', name: 'Moon and sky' },
  { id: 'rain', name: 'Rain and mist' },
  { id: 'lighthouse', name: 'Lighthouse' },
  { id: 'boat', name: 'Boat physics' },
  { id: 'boatLook', name: 'Boat look' },
  { id: 'cliff', name: 'Cliff' },
  { id: 'birds', name: 'Birds' },
  { id: 'sound', name: 'Sound' },
  { id: 'camera', name: 'Camera' },
  { id: 'image', name: 'Final image' },
  { id: 'quality', name: 'Quality' },
];

export const SETTINGS: Setting[] = [
  ...sea, ...foam, ...storm, ...clouds, ...moon, ...rain, ...lighthouse, ...boat,
  ...boatLook, ...cliff, ...birds, ...sound, ...camera, ...image, ...quality,
];
