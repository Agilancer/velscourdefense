// The battlefield in Velscour's iso tiles: each region dresses a map in one of the main game's floor/prop packs
// (assets/tiles/*), recoloured where a region needs it (Frostfang's ice, the Rift's blood). A map becomes a set of
// tile columns (top floor + cliff faces down to the next tile or the diorama's base), cached once per battle.
import { makeCanvas, RNG, shade, rgba, drawFiltered } from '../core/util.js';
import { loadImage, loadAssetJSON } from '../core/assets.js';
import { K } from '../battle/map.js';

export const TW = 64, TH = 32, HW = 32, HH = 16, HZ = 15;   // tile size and world px per height level
export const isoX = (x, y) => (x - y) * HW;
export const isoY = (x, y, z = 0) => (x + y) * HH - z * HZ;

// pack: assets/tiles/<pack>; ground/path/pad: floor names; big/small: scatter (or town object) names
export const THEMES = {
  outskirts: { cliffTex: 'rubble', town: true, ground: ['grass', 'grass', 'dense_meadow', 'trampled_verge'], path: ['dirt', 'dirt', 'gravel'], pad: 'irregular_flagstone',
    big: ['t_ancient_oak', 't_crooked_oak', 't_mature_ash', 't_orchard_pear', 't_tall_elm', 't_medium_fir', 't_twin_birch'], small: ['moss_boulder', 'hay_bale', 'wildflowers', 'leafy_shrub', 'fieldstone_cluster', 'thorn_bush', 'mushrooms'],
    cliff: '#6b5840', water: '#2f6a8a', sky: ['#1a2a3a', '#0a1018'], ambient: 'firefly', amb: 'forest_night' },
  catacombs: { cliffTex: 'cata_wall', pack: 'catacombs', ground: ['charcoal_flagstone', 'ossuary_aggregate', 'crypt_limestone', 'grave_gravel'], path: ['weathered_cobbles', 'slate_bricks'], pad: 'mortuary_tesserae',
    big: ['effigy_sarcophagus', 'headless_angel', 'funerary_obelisk', 'torch_stand', 'iron_candelabrum', 'kneeling_mourner'], small: ['skull_pyramid', 'long_bone_heap', 'ossuary_urn', 'vigil_candles', 'burial_urn_cluster', 'offering_bowl'],
    cliff: '#4a4440', water: '#1c3a3a', sky: ['#14100e', '#050404'], ambient: 'dust', amb: 'cave' },
  cathedral: { cliffTex: 'ashlar', pack: 'cathedral_graveyard', ground: ['grave_soil', 'dead_grass', 'moss_cobbles', 'grave_gravel'], path: ['nave_flagstone', 'limestone_squares'], pad: 'marble_checker',
    big: ['mourning_angel', 'celtic_cross', 'saint_statue', 'knight_chest_tomb', 'funerary_obelisk', 'confessional'], small: ['rounded_headstone', 'broken_headstone', 'squat_cross', 'votive_candles', 'grave_lantern', 'dry_wreath'],
    cliff: '#5a4c44', water: '#203038', sky: ['#2a1a14', '#0a0606'], ambient: 'ember', amb: 'inside_night' },
  frostfang: { cliffTex: 'snowrock_1', pack: 'castle_keep', filter: 'saturate(0.35) brightness(1.3) hue-rotate(-12deg) contrast(0.95)', ground: ['pale_keep_limestone', 'bluegray_bastion_slate', 'ivory_chapel_marble', 'rough_battlement_block'], path: ['weathered_gatehouse_flag', 'charcoal_guardstone'], pad: 'royal_inlay_slab',
    big: ['knight_memorial', 'stone_gargoyle', 'carved_lion_statue', 'toppled_column'], small: ['cannonball_pile', 'cracked_tile_rubble', 'broken_lance', 'brazier_ash'],
    cliff: '#8aa2b6', water: '#7ab8d8', sky: ['#2a3a4a', '#0c141c'], ambient: 'snow', amb: 'forest_day_storm' },
  sand: { cliffTex: 'limestone_1', sand: true, ground: ['fine_dune_sand', 'rippled_amber_sand', 'pale_leeward_sand', 'wind_combed_sand', 'mica_sand'], path: ['ochre_hardpan', 'footprinted_sand'], pad: 'rose_quartz_gravel',
    big: ['scatter_01_palm_stump', 'scatter_03_bent_desert_palm', 'scatter_09_wind_carved_boulder', 'scatter_11_fossil_ribcage', 'scatter_12_giant_skull', 'scatter_04_thorn_acacia'], small: ['tree_04_saltbush', 'tree_06_spiny_aloe', 'tree_05_dry_reeds', 'tree_02_dwarf_palm'],
    cliff: '#b8864e', water: '#3a8ab0', sky: ['#5a3a20', '#1a0e06'], ambient: 'sand', amb: 'beach' },
  forest: { cliffTex: 'cata_earth', pack: 'dark_forest', trees: true, ground: ['black_loam', 'pine_needles', 'dead_leaves', 'damp_moss', 'dark_turf'], path: ['gravel_path', 'packed_mud'], pad: 'shale_chips',
    big: ['@trees'], small: ['moss_boulder', 'fern_clump', 'poison_mushrooms', 'pale_mushrooms', 'twisted_roots', 'stone_cairn', 'lantern_stake'],
    cliff: '#3e3428', water: '#1e3828', sky: ['#0e1a12', '#030604'], ambient: 'spore', amb: 'forest_night' },
  ironcrown: { cliffTex: 'block', hb: ['tower', 'buttress', 'balustrade'], pack: 'castle_keep', ground: ['pale_keep_limestone', 'bluegray_bastion_slate', 'mossline_foundation_stone', 'rough_battlement_block'], path: ['weathered_gatehouse_flag', 'crimson_armory_brick'], pad: 'royal_inlay_slab',
    big: ['royal_banner_stand', 'empty_suit_of_armor', 'keep_ballista', 'siege_cannon_wreck', 'knight_memorial', 'carved_lion_statue'], small: ['cannonball_pile', 'broken_lance', 'smashed_heraldic_shield', 'spear_bundle', 'armory_barrel'],
    cliff: '#6a6660', water: '#24485a', sky: ['#2a1c18', '#080606'], ambient: 'ember', amb: 'inside_day' },
  rift: { cliffTex: 'basalt_1', pack: 'cathedral_graveyard', filter: 'hue-rotate(-28deg) saturate(1.7) brightness(0.62) contrast(1.15)', ground: ['grave_soil', 'choir_slate', 'grave_gravel', 'dead_grass'], path: ['nave_flagstone', 'terracotta_nave'], pad: 'marble_checker',
    big: ['saint_statue', 'buttress_fragment', 'pipe_organ', 'funerary_obelisk', 'mourning_angel'], small: ['broken_urn', 'tracery_rubble', 'votive_candles', 'ivy_roots'],
    cliff: '#3a0e16', water: '#5a0a14', lava: true, sky: ['#2a0610', '#060104'], ambient: 'riftmote', amb: 'cave_storm' },
  // Acts II and III (big/small props come from the pack's own scatter when not listed)
  sewers: { cliffTex: 'cata_wall3', pack: 'sewers', ground: ['packed_grit_muck', 'wet_pebble_silt', 'algae_cobbles', 'calcified_limestone'], path: ['sewer_cobbles', 'culvert_brick_pavers'], pad: 'iron_studded_flagstone',
    cliff: '#3c4038', water: '#3a4a22', sky: ['#121a14', '#030504'], ambient: 'spore', amb: 'cave' },
  glasswind: { cliffTex: 'limestone_1', sand: true, filter: 'saturate(1.25) hue-rotate(-12deg) brightness(1.12) contrast(1.05)', ground: ['mica_sand', 'pale_leeward_sand', 'wind_combed_sand', 'fine_dune_sand'], path: ['ochre_hardpan'], pad: 'rose_quartz_gravel',
    big: ['scatter_09_wind_carved_boulder', 'scatter_12_giant_skull', 'scatter_11_fossil_ribcage', 'scatter_05_dead_snag'], small: ['tree_04_saltbush', 'tree_06_spiny_aloe'],
    cliff: '#c8a070', water: '#5ab0c8', sky: ['#6a4a2a', '#1a0e06'], ambient: 'sand', amb: 'beach_storm' },
  boneorchard: { cliffTex: 'skulls2', pack: 'dark_forest', trees: true, filter: 'grayscale(0.6) sepia(0.35) brightness(0.95)', ground: ['dead_leaves', 'root_soil', 'peat', 'shale_chips'], path: ['gravel_path', 'packed_mud'], pad: 'shale_chips',
    small: ['wolf_bones', 'deer_skull', 'twisted_roots', 'dead_bramble', 'stone_cairn'], cliff: '#5a5044', water: '#2a2a22', sky: ['#2a241e', '#080604'], ambient: 'dust', amb: 'forest_day' },
  hoarfrost: { cliffTex: 'snowrock_1', pack: 'castle_keep', filter: 'saturate(0.2) brightness(1.45) hue-rotate(-20deg)', ground: ['pale_keep_limestone', 'ivory_chapel_marble', 'bluegray_bastion_slate'], path: ['weathered_gatehouse_flag', 'rough_battlement_block'], pad: 'royal_inlay_slab',
    big: ['knight_memorial', 'empty_suit_of_armor', 'stone_gargoyle', 'carved_lion_statue'], small: ['cannonball_pile', 'broken_lance', 'cracked_tile_rubble'], cliff: '#a8c4d8', water: '#9ad8f0', sky: ['#3a4a5a', '#0c141c'], ambient: 'snow', amb: 'forest_night_storm' },
  sunken: { cliffTex: 'stone', pack: 'eternal_breach', filter: 'hue-rotate(150deg) saturate(1.2) brightness(0.85)', ground: ['weathered_limestone', 'mossless_cobble', 'cold_grave_gravel', 'ossuary_chips'], path: ['riftworn_flagstone', 'chapel_terracotta'], pad: 'bone_inlay_mosaic',
    cliff: '#2a4a50', water: '#1a6a7a', sky: ['#0e2a30', '#02080a'], ambient: 'spore', amb: 'sea' },
  caldera: { cliffTex: 'basalt_1', pack: 'catacombs', filter: 'sepia(0.6) hue-rotate(-25deg) saturate(2) brightness(0.75)', ground: ['black_basalt', 'charcoal_flagstone', 'grave_gravel', 'burial_terracotta'], path: ['slate_bricks', 'weathered_cobbles'], pad: 'mortuary_tesserae',
    big: ['incense_brazier', 'torch_stand', 'funerary_obelisk', 'fallen_column'], small: ['gothic_rubble', 'ossuary_urn', 'skull_pyramid'], cliff: '#3a1a0e', water: '#ff6a20', lava: true, sky: ['#3a1206', '#0a0402'], ambient: 'ember', amb: 'cave_storm' },
  veilscar: { cliffTex: 'granite_1', pack: 'veilscar_march', ground: ['rift_heath_loam', 'ash_bruised_turf', 'dead_fern_soil', 'black_peat', 'cracked_heather'], path: ['violet_seam_gravel', 'split_slate_ground'], pad: 'moonlit_clay',
    cliff: '#3a2c44', water: '#3a2a5a', sky: ['#24163a', '#06040c'], ambient: 'riftmote', amb: 'forest_night' },
  abbey: { cliffTex: 'ashlar', pack: 'cathedral_graveyard', filter: 'saturate(0.5) hue-rotate(190deg) brightness(1.05)', ground: ['nave_flagstone', 'limestone_squares', 'choir_slate', 'grave_soil'], path: ['marble_checker', 'terracotta_nave'], pad: 'marble_checker',
    big: ['mourning_angel', 'saint_statue', 'confessional', 'pipe_organ', 'celtic_cross'], small: ['votive_candles', 'broken_headstone', 'grave_lantern', 'funeral_flowers'], cliff: '#5a5a66', water: '#304050', sky: ['#1e2230', '#06070a'], ambient: 'dust', amb: 'inside_night_rain' },
  mirefen: { cliffTex: 'cata_earth', pack: 'dark_forest', trees: true, filter: 'hue-rotate(35deg) saturate(1.3) brightness(0.85)', ground: ['damp_moss', 'black_loam', 'peat', 'packed_mud'], path: ['packed_mud', 'gravel_path'], pad: 'shale_chips',
    small: ['poison_mushrooms', 'pale_mushrooms', 'fern_clump', 'reeds', 'hollow_log'], cliff: '#2e3a22', water: '#3a4a1a', sky: ['#14200e', '#040602'], ambient: 'spore', amb: 'river_loop' },
  foundry: { cliffTex: 'block', pack: 'castle_keep', filter: 'sepia(0.7) saturate(1.4) hue-rotate(-10deg) brightness(0.8)', ground: ['charcoal_guardstone', 'sootdark_great_hall', 'rough_battlement_block'], path: ['crimson_armory_brick', 'weathered_gatehouse_flag'], pad: 'royal_inlay_slab',
    big: ['siege_cannon_wreck', 'keep_ballista', 'chain_winch', 'drawbridge_crank', 'armory_barrel'], small: ['cannonball_pile', 'spear_bundle', 'cracked_tile_rubble'], cliff: '#4a3020', water: '#a04a10', lava: true, sky: ['#2a1a10', '#080402'], ambient: 'ember', amb: 'torch_loop' },
  breach: { cliffTex: 'cata_rubble', pack: 'eternal_breach', ground: ['ashen_grave_cobbles', 'rootbound_burial_earth', 'ossuary_chips', 'black_slag_basalt'], path: ['riftworn_flagstone', 'bone_inlay_mosaic'], pad: 'chapel_terracotta',
    cliff: '#2a1830', water: '#2a0a3a', sky: ['#1e0e2a', '#05020a'], ambient: 'riftmote', amb: 'cave_storm' },
  ashroad: { cliffTex: 'ash_1', pack: 'veilscar_march', filter: 'grayscale(0.85) brightness(0.8) sepia(0.2)', ground: ['ash_bruised_turf', 'black_peat', 'bone_dust_patch', 'split_slate_ground'], path: ['iron_sand_track', 'violet_seam_gravel'], pad: 'moonlit_clay',
    cliff: '#3a3632', water: '#2a2a2a', sky: ['#24201c', '#060504'], ambient: 'ember', amb: 'cave_storm' },
  deeps: { cliffTex: 'stone', pack: 'sewers', filter: 'brightness(0.55) saturate(0.6) hue-rotate(180deg)', ground: ['packed_grit_muck', 'calcified_limestone', 'wet_pebble_silt'], path: ['sewer_cobbles', 'weathered_sluice_slabs'], pad: 'iron_studded_flagstone',
    cliff: '#1e2228', water: '#0e1a24', sky: ['#080a10', '#010203'], ambient: 'dust', amb: 'cave' },
  crystal: { cliffTex: 'granite_1', pack: 'catacombs', filter: 'hue-rotate(160deg) saturate(1.8) brightness(1.1)', ground: ['crypt_limestone', 'black_basalt', 'ossuary_aggregate', 'charcoal_flagstone'], path: ['slate_bricks', 'weathered_cobbles'], pad: 'mortuary_tesserae',
    big: ['funerary_obelisk', 'headless_angel', 'votive_idol', 'fallen_column'], small: ['vigil_candles', 'offering_bowl', 'ossuary_urn'], cliff: '#2a5a6a', water: '#4ad8e8', sky: ['#0e2a3a', '#02080c'], ambient: 'riftmote', amb: 'cave_rain' },
  drowned: { cliffTex: 'cata_wall3', pack: 'eternal_breach', filter: 'hue-rotate(185deg) saturate(1.3) brightness(0.75)', ground: ['weathered_limestone', 'mossless_cobble', 'cold_grave_gravel'], path: ['riftworn_flagstone', 'chapel_terracotta'], pad: 'bone_inlay_mosaic',
    cliff: '#1a3048', water: '#0a3a5a', sky: ['#0a1a2e', '#02050a'], ambient: 'spore', amb: 'sea_storm' },
  morrow: { cliffTex: 'ashlar', pack: 'cathedral_graveyard', filter: 'grayscale(0.9) brightness(1.15) sepia(0.15)', ground: ['dead_grass', 'grave_soil', 'grave_gravel', 'muddy_path'], path: ['limestone_squares', 'nave_flagstone'], pad: 'marble_checker',
    big: ['celtic_cross', 'knight_chest_tomb', 'mourning_angel', 'funerary_obelisk'], small: ['broken_headstone', 'rounded_headstone', 'dry_wreath', 'old_grave_mound'], cliff: '#6a6660', water: '#3a3a3a', sky: ['#2e2c2a', '#080808'], ambient: 'dust', amb: 'forest_day_storm' },
  teeth: { cliffTex: 'block', pack: 'castle_keep', filter: 'hue-rotate(-30deg) saturate(2) brightness(0.7) sepia(0.3)', ground: ['crimson_armory_brick', 'charcoal_guardstone', 'sootdark_great_hall'], path: ['weathered_gatehouse_flag', 'rough_battlement_block'], pad: 'royal_inlay_slab',
    big: ['stone_gargoyle', 'broken_throne', 'chapel_window_ruin', 'ruined_doorway'], small: ['cracked_tile_rubble', 'prison_shackle', 'brazier_ash'], cliff: '#3a0a10', water: '#8a1018', lava: true, sky: ['#2a0608', '#060102'], ambient: 'ember', amb: 'cave_storm' },
  archive: { cliffTex: 'cata_block', pack: 'cathedral_graveyard', filter: 'sepia(0.8) saturate(2.2) hue-rotate(-20deg) brightness(0.85)', ground: ['nave_flagstone', 'terracotta_nave', 'choir_slate'], path: ['marble_checker', 'limestone_squares'], pad: 'marble_checker',
    big: ['pipe_organ', 'prayer_lectern', 'confessional', 'cathedral_altar'], small: ['votive_candles', 'tracery_rubble', 'resting_censer'], cliff: '#4a2010', water: '#ff7a20', lava: true, sky: ['#3a1406', '#0a0402'], ambient: 'ember', amb: 'torch_loop' },
  hooks: { cliffTex: 'cata_earth', pack: 'dark_forest', trees: true, filter: 'hue-rotate(250deg) saturate(1.4) brightness(0.75)', ground: ['black_loam', 'damp_moss', 'root_soil', 'dark_turf'], path: ['gravel_path', 'packed_mud'], pad: 'shale_chips',
    small: ['spider_eggs', 'wrapped_corpse', 'hanging_effigy', 'twisted_roots', 'dead_bramble'], cliff: '#2a1a34', water: '#1a0e2a', sky: ['#180e24', '#040208'], ambient: 'spore', amb: 'forest_night' },
  rampart: { cliffTex: 'block', hb: ['tower', 'buttress', 'gothic_arch'], pack: 'castle_keep', filter: 'saturate(0.3) brightness(0.65) contrast(1.2)', ground: ['bluegray_bastion_slate', 'rough_battlement_block', 'charcoal_guardstone'], path: ['weathered_gatehouse_flag', 'pale_keep_limestone'], pad: 'royal_inlay_slab',
    big: ['keep_ballista', 'empty_suit_of_armor', 'stone_keep_crest', 'chain_winch'], small: ['cannonball_pile', 'spear_bundle', 'broken_lance'], cliff: '#3a3c40', water: '#20242a', sky: ['#1a1c20', '#040506'], ambient: 'snow', amb: 'inside_night_storm' },
  hall: { cliffTex: 'basalt_1', pack: 'eternal_breach', filter: 'hue-rotate(-50deg) saturate(2) brightness(0.5) contrast(1.3)', ground: ['black_slag_basalt', 'ossuary_chips', 'ashen_grave_cobbles'], path: ['bone_inlay_mosaic', 'riftworn_flagstone'], pad: 'chapel_terracotta',
    cliff: '#1a0408', water: '#3a020a', lava: true, sky: ['#1a0206', '#030001'], ambient: 'riftmote', amb: 'cave_storm' },
  throne: { cliffTex: 'basalt_1', pack: 'eternal_breach', filter: 'hue-rotate(-40deg) saturate(1.6) brightness(0.6) contrast(1.2)', ground: ['black_slag_basalt', 'ashen_grave_cobbles', 'ossuary_chips'], path: ['bone_inlay_mosaic', 'riftworn_flagstone'], pad: 'chapel_terracotta',
    cliff: '#2a0610', water: '#5a0a14', lava: true, sky: ['#2a0610', '#060104'], ambient: 'riftmote', amb: 'cave_storm' },
  // Act VI, City State Phobos (tools/import_velscour.mjs: VELSCOUR's Phobos quarters and the Snowy Summit; textures and
  // the Castle Velscour pieces from velscourtactics and hollowbound, tools/import_worlds.py)
  rookeries: { pack: 'ph_slums', packs: ['ph_city'], scatter: 'sewers', cliffTex: 'cata_wall3', ground: ['gravel', 'grey_plaster', 'tex:dirt_2', 'gravel'], path: ['boards'], pad: 'setts',
    cliff: '#3a3630', water: '#2a3a40', sky: ['#1c1a22', '#08070c'], ambient: 'dust', amb: 'inside_night_rain' },
  boneyards: { pack: 'ph_bones', packs: ['ph_marches'], scatter: 'catacombs', cliffTex: 'skulls', ground: ['grave_gravel', 'tex:cata_bones', 'bone_stone', 'tex:cata_earth'], path: ['ossuary_wall'], pad: 'castle_stone',
    cliff: '#4a4236', water: '#3a4a3a', sky: ['#1e1c18', '#080706'], ambient: 'dust', amb: 'cave' },
  towerring: { pack: 'ph_sewers', packs: ['ph_marches'], scatter: 'sewers', cliffTex: 'cata_wall3', ground: ['wet_grit', 'sewer_floor', 'tex:moss_1', 'slime'], path: ['flags', 'march_gravel'], pad: 'castle_stone',
    cliff: '#2a3432', water: '#1e4a4a', sky: ['#0e1e22', '#040a0c'], ambient: 'spore', amb: 'river_loop' },
  cinder: { pack: 'ph_cinder', packs: ['ph_city'], scatter: 'eternal_breach', cliffTex: 'basalt_1', ground: ['ash_ground', 'soot_plaster', 'tex:ash_1', 'tex:rust_1'], path: ['setts', 'char_timber'], pad: 'market_flags',
    cliff: '#2a1a12', water: '#7a2a0a', lava: true, sky: ['#2a1008', '#080302'], ambient: 'ember', amb: 'torch_loop' },
  summit: { pack: 'snowy_summit', cliffTex: 'snowrock_1', ground: ['windpacked_snow', 'wind_ripples', 'blue_snow_crust', 'powdered_gravel', 'exposed_pebbles', 'drift_lip'], path: ['compact_snow_path', 'frosted_cobbles', 'snowy_slate_flags'], pad: 'summit_shrine_paving',
    cliff: '#6a7a8a', water: '#5a8aaa', sky: ['#4a5a6a', '#10161e'], ambient: 'snow', amb: 'forest_day_storm' },
  phobos: { pack: 'ph_keep', packs: ['ph_castle', 'ph_wall'], scatter: 'castle_keep', hb: [], cliffTex: 'ashlar', ground: ['keep_smooth', 'castle_stone', 'wall_setts', 'tex:cata_floor4'], path: ['wine_rug', 'plum_damask'], pad: 'inlay',
    cliff: '#2e2a30', water: '#3a1a2a', sky: ['#1e1420', '#060408'], ambient: 'riftmote', amb: 'inside_night_storm' },
};

const atlases = new Map();
/** Load a theme's floor and prop atlases; returns { floors: name -> src, props: name -> src } (src = {img,x,y,w,h,ox,oy,k}). */
export async function loadTheme(id) {
  if (atlases.has(id)) return atlases.get(id);
  const T = THEMES[id], floors = {}, props = {};
  if (T.town) {
    const [j, ground, objects] = await Promise.all([loadAssetJSON('assets/tiles/town/town.json'), loadImage('assets/tiles/town/ground.webp'), loadImage('assets/tiles/town/objects.webp')]);
    for (const [n, [x, y]] of Object.entries(j.floors)) floors[n] = { img: ground, x, y, w: 160, h: 80 };
    for (const [n, [x, y, w, h, ox, oy]] of Object.entries(j.objects)) props[n] = { img: objects, x, y, w, h, ox, oy, k: 0.4 };
  } else if (T.sand) {
    const p = 'assets/tiles/sea_of_sand/', [j, fl, sc, tr] = await Promise.all([loadAssetJSON(p + 'pack.json'), loadImage(p + 'floor.webp'), loadImage(p + 'scatter.webp'), loadImage(p + 'tree.webp')]);
    for (const f of j.atlases.floor) floors[f.name] = { img: fl, x: f.x, y: f.y, w: f.w, h: f.h };
    for (const [list, img] of [[j.atlases.scatter, sc], [j.atlases.tree, tr]]) for (const s of list) props[s.name.replace(/^scatter_\d+_|^tree_\d+_/, (m) => m)] = { img, x: s.x, y: s.y, w: s.w, h: s.h, ox: -s.pivot[0], oy: -s.pivot[1], k: 0.42 };
  } else {
    const p = `assets/tiles/${T.pack}/`, [j, fl] = await Promise.all([loadAssetJSON(p + 'pack.json'), loadImage(p + 'floors.webp')]);
    for (const f of j.floors) floors[f.name] = { img: fl, x: f.x, y: f.y, w: f.w, h: f.h };
    // more floors from other packs (the Phobos quarters mix two or three), the props from another pack if this one has none
    for (const e of T.packs || []) {
      const q = `assets/tiles/${e}/`, [ej, ef] = await Promise.all([loadAssetJSON(q + 'pack.json'), loadImage(q + 'floors.webp')]);
      for (const f of ej.floors) floors[f.name] ||= { img: ef, x: f.x, y: f.y, w: f.w, h: f.h };
    }
    const sp = T.scatter ? `assets/tiles/${T.scatter}/` : p, [sj, sc] = await Promise.all([T.scatter ? loadAssetJSON(sp + 'pack.json') : j, loadImage(sp + 'scatter.webp')]);
    j.scatter = sj.scatter;
    for (const s of j.scatter) props[s.name] = { img: sc, x: s.x, y: s.y, w: s.w, h: s.h, ox: s.ox, oy: s.oy, k: 0.4 };
    // a pack without hand-picked props: its tall pieces stand on the T cells, its small ones scatter
    if (!T.big) T.big = j.scatter.filter((s) => s.h >= 100 && s.block !== false).map((s) => s.name);
    if (!T.small) T.small = j.scatter.filter((s) => s.h < 80).map((s) => s.name);
    if (T.trees) {
      const [tj, ti] = await Promise.all([loadAssetJSON(p + 'trees.json'), loadImage(p + 'trees.webp')]);
      T.big = [];
      for (const t of tj.trees) { props['tree:' + t.name] = { img: ti, x: t.x, y: t.y, w: t.w, h: t.h, ox: t.ox, oy: t.oy, k: 0.62 * (t.scale || 0.5) * 2 * 0.55 }; T.big.push('tree:' + t.name); }
    }
  }
  // hollowbound's Castle Velscour pieces (tools/import_worlds.py) stand among the big props
  if (T.hb) {
    const [hj, hi] = await Promise.all([loadAssetJSON('assets/tiles/hb_castle/props.json'), loadImage('assets/tiles/hb_castle/props.webp')]);
    for (const q of hj.props) { props['hb:' + q.name] = { img: hi, x: q.x, y: q.y, w: q.w, h: q.h, ox: q.ox, oy: q.oy, k: q.k }; if (!T.hb.length || T.hb.includes(q.name)) (T.big ||= []).push('hb:' + q.name); }
  }
  // velscourtactics' painted textures (tools/import_worlds.py): 'tex:<name>' grounds and roads, cliffTex faces
  const texNames = [...(T.ground || []), ...(T.path || []), T.pad || ''].filter((n) => n.startsWith('tex:')).map((n) => n.slice(4));
  if (T.cliffTex) texNames.push(T.cliffTex);
  const tx = {};
  if (texNames.length) {
    const [xj, xi] = await Promise.all([loadAssetJSON('assets/tiles/tex/tex.json'), loadImage('assets/tiles/tex/tex.webp')]);
    for (const n of new Set(texNames)) { const r = xj.tex[n]; if (!r) continue; const c = makeCanvas(r[2], r[3]); c.getContext('2d').drawImage(xi, r[0], r[1], r[2], r[3], 0, 0, r[2], r[3]); tx[n] = c; floors['tex:' + n] = { tex: c }; }
  }
  if (T.filter) { // recolour every floor/prop atlas once (Frostfang's ice, the Rift's blood)
    const done = new Map();
    const recolor = (img) => {
      if (done.has(img)) return done.get(img);
      const c = makeCanvas(img.width, img.height);
      drawFiltered(c.getContext('2d'), T.filter, img, 0, 0);   // (by hand where canvas filters don't work)
      done.set(img, c);
      return c;
    };
    for (const s of [...Object.values(floors), ...Object.values(props)]) if (s.img) s.img = recolor(s.img); else s.tex = recolor(s.tex);
    for (const n of Object.keys(tx)) tx[n] = floors['tex:' + n].tex;
  }
  const r = { floors, props, tex: tx };
  atlases.set(id, r);
  return r;
}

// a rock face texture per cliff colour: strata, cracks and grit (generated once)
const rockCache = new Map();
function rockTexture(col, lava) {
  if (rockCache.has(col)) return rockCache.get(col);
  const c = makeCanvas(64, 64), x = c.getContext('2d'), rng = new RNG('rock:' + col);
  x.fillStyle = col; x.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 6 + rng.int(0, 5)) { x.fillStyle = rgba(shade(col, -0.35), 0.5); x.fillRect(0, y, 64, 1); x.fillStyle = rgba(shade(col, 0.18), 0.35); x.fillRect(0, y + 1, 64, 1); }
  for (let i = 0; i < 140; i++) { x.fillStyle = rgba(rng.chance(0.5) ? shade(col, 0.25) : shade(col, -0.4), rng.range(0.2, 0.6)); x.fillRect(rng.int(0, 63), rng.int(0, 63), rng.int(1, 3), rng.int(1, 2)); }
  for (let i = 0; i < 6; i++) {
    x.strokeStyle = lava ? 'rgba(255,90,40,0.75)' : rgba(shade(col, -0.55), 0.7); x.lineWidth = lava ? 1.4 : 1;
    x.beginPath(); let px = rng.int(0, 63), py = rng.int(0, 63); x.moveTo(px, py);
    for (let k = 0; k < 4; k++) { px += rng.int(-8, 8); py += rng.int(3, 9); x.lineTo(px, py); }
    x.stroke();
  }
  rockCache.set(col, c);
  return c;
}

// a cliff face from a painted texture: half size (a course of stone about a height level), shaded, lava-cracked if hot
function cliffFrom(img, lava) {
  if (cliffCache.has(img)) return cliffCache.get(img);
  const w = Math.max(32, Math.round(img.width / 2)), c = makeCanvas(w, 64), x = c.getContext('2d'), rng = new RNG('cliff:' + w);
  x.drawImage(img, 0, 0, w, 64);
  x.fillStyle = 'rgba(8,10,18,0.28)'; x.fillRect(0, 0, w, 64);
  if (lava) for (let i = 0; i < 5; i++) {
    x.strokeStyle = 'rgba(255,100,40,0.8)'; x.lineWidth = 1.3;
    x.beginPath(); let px = rng.int(0, w - 1), py = rng.int(0, 63); x.moveTo(px, py);
    for (let k = 0; k < 4; k++) { px += rng.int(-8, 8); py += rng.int(3, 9); x.lineTo(px, py); }
    x.stroke();
  }
  cliffCache.set(img, c);
  return c;
}
const cliffCache = new Map();
const TEX_S = 52;   // texture px per tile edge for projected grounds (a 128 px texture spans about 2.5 tiles)

const diamond = (x, cx, cy) => { x.beginPath(); x.moveTo(cx, cy - HH); x.lineTo(cx + HW, cy); x.lineTo(cx, cy + HH); x.lineTo(cx - HW, cy); x.closePath(); };

/**
 * The map dressed: { cols: [{x,y,key,img,ox,oy,occl}], props: [...], base, bounds } with every column a canvas whose
 * (ox,oy) is the offset of the tile's north vertex at its height. occl: a column taller than a tile behind it
 * (drawn again over sprites behind it).
 */
export function dressMap(map, themeId, tex) {
  const T = THEMES[themeId], rng = new RNG('dress:' + map.n), cols = [], props = [];
  const minH = Math.min(...map.hgt), base = minH - 2;
  // grounds come in patches (smooth noise picks the floor, a little jitter breaks the contours), roads tile by tile
  const gw = Math.ceil(map.w / 3.2) + 2, lat = Array.from({ length: gw * (Math.ceil(map.h / 3.2) + 2) }, () => rng.next());
  const patch = (x, y) => { const fx = x / 3.2, fy = y / 3.2, ix = fx | 0, iy = fy | 0, tx = fx - ix, ty = fy - iy, sm = (t) => t * t * (3 - 2 * t), a = lat[iy * gw + ix], b = lat[iy * gw + ix + 1], c = lat[(iy + 1) * gw + ix], d = lat[(iy + 1) * gw + ix + 1];
    return (a + (b - a) * sm(tx)) * (1 - sm(ty)) + (c + (d - c) * sm(tx)) * sm(ty); };
  const pickFloor = (list, x, y) => {
    const n = list === T.ground ? list[Math.min(list.length - 1, Math.floor(Math.max(0, (patch(x, y) - 0.5) * 1.7 + 0.5 + (rng.next() - 0.5) * 0.16) * list.length))] : list[(x * 7 + y * 13 + (rng.next() * 3 | 0)) % list.length];
    return tex.floors[n] || Object.values(tex.floors)[0];
  };
  const painted = !!(T.cliffTex && tex.tex?.[T.cliffTex]), rock = painted ? cliffFrom(tex.tex[T.cliffTex], T.lava) : rockTexture(T.cliff, T.lava);
  let bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9;
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    const i = map.I(x, y), k = map.kind[i], h = map.hgt[i], water = k === K.WATER;
    const top = water ? h - 0.35 : h;
    // faces drop to the neighbour in front (+x: SE face, +y: SW face) or, at the edge, to the diorama's base
    const se = x + 1 < map.w ? Math.max(0, top - (map.kind[map.I(x + 1, y)] === K.WATER ? map.hgt[map.I(x + 1, y)] - 0.35 : map.hgt[map.I(x + 1, y)])) : top - base;
    const sw = y + 1 < map.h ? Math.max(0, top - (map.kind[map.I(x, y + 1)] === K.WATER ? map.hgt[map.I(x, y + 1)] - 0.35 : map.hgt[map.I(x, y + 1)])) : top - base;
    const depth = Math.max(se, sw) * HZ, cw = TW + 2, chh = TH + depth + 2;
    const c = makeCanvas(cw, chh), g = c.getContext('2d'), cx = HW + 1, cy = HH + 1;
    // cliff faces
    for (const [face, d] of [['sw', sw], ['se', se]]) {
      if (d <= 0) continue;
      const dz = d * HZ;
      g.save();
      g.beginPath();
      if (face === 'sw') { g.moveTo(cx - HW, cy); g.lineTo(cx, cy + HH); g.lineTo(cx, cy + HH + dz); g.lineTo(cx - HW, cy + dz); }
      else { g.moveTo(cx, cy + HH); g.lineTo(cx + HW, cy); g.lineTo(cx + HW, cy + dz); g.lineTo(cx, cy + HH + dz); }
      g.closePath(); g.clip();
      const k = face === 'sw' ? 0.5 : -0.5;
      if (painted) { // anchored to the world, so courses of stone run on unbroken from one column to the next
        const Ox = isoX(x + 0.5, y + 0.5) - cx, Oy = isoY(x + 0.5, y + 0.5, top) - cy;
        g.setTransform(1, k, 0, 1, -Ox, -Oy);
        const ys = [0, cw].flatMap((cxx) => [0, chh].map((cyy) => cyy + Oy - k * (cxx + Ox)));
        g.fillStyle = g.createPattern(rock, 'repeat'); g.fillRect(Ox - 4, Math.min(...ys) - 4, cw + 8, Math.max(...ys) - Math.min(...ys) + 8);
      } else {
        g.setTransform(1, k, 0, 1, 0, 0);
        g.fillStyle = g.createPattern(rock, 'repeat'); g.fillRect(-10, -40, 120, chh + 80);
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      const gr = g.createLinearGradient(0, cy, 0, cy + HH + dz);
      gr.addColorStop(0, face === 'sw' ? 'rgba(0,0,0,0.12)' : 'rgba(0,0,0,0.32)'); gr.addColorStop(1, 'rgba(0,0,0,0.7)');
      g.fillStyle = gr; g.fillRect(0, 0, cw, chh);
      g.restore();
      g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 1;
      g.beginPath();
      if (face === 'sw') { g.moveTo(cx - HW, cy); g.lineTo(cx - HW, cy + dz); } else { g.moveTo(cx + HW, cy); g.lineTo(cx + HW, cy + dz); }
      g.stroke();
    }
    // the top
    g.save(); diamond(g, cx, cy); g.clip();
    if (water) {
      const wg = g.createLinearGradient(cx - HW, cy - HH, cx + HW, cy + HH);
      wg.addColorStop(0, shade(T.water, 0.15)); wg.addColorStop(1, shade(T.water, -0.3));
      g.fillStyle = wg; g.fillRect(0, 0, cw, TH + 2);
    } else {
      const src = k === K.PATH ? pickFloor(T.path, x, y) : k === K.POST ? (tex.floors[T.pad] || pickFloor(T.ground, x, y)) : pickFloor(T.ground, x, y);
      if (src.tex) { // a painted texture laid flat on the diamond, anchored to the world so it runs on across tiles
        g.setTransform(HW / TEX_S, HH / TEX_S, -HW / TEX_S, HH / TEX_S, cx, cy - HH);
        g.translate(-x * TEX_S, -y * TEX_S);
        g.fillStyle = g.createPattern(src.tex, 'repeat'); g.fillRect(x * TEX_S - 2, y * TEX_S - 2, TEX_S + 4, TEX_S + 4);
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.fillStyle = `rgba(0,0,0,${(rng.next() * 0.1).toFixed(3)})`; g.fillRect(0, 0, cw, TH + 2);
      } else g.drawImage(src.img, src.x, src.y, src.w, src.h, cx - HW - 0.6, cy - HH - 0.6, TW + 1.2, TH + 1.2);
      if (k === K.PATH) { // a darker rim where the road meets the ground
        g.strokeStyle = 'rgba(20,12,6,0.35)'; g.lineWidth = 2;
        const edge = (nx, ny) => !map.isRoad(nx, ny) && !(map.inb(nx, ny) && map.kind[map.I(nx, ny)] === K.WATER);
        g.beginPath();
        if (edge(x, y - 1)) { g.moveTo(cx, cy - HH); g.lineTo(cx + HW, cy); }
        if (edge(x + 1, y)) { g.moveTo(cx + HW, cy); g.lineTo(cx, cy + HH); }
        if (edge(x, y + 1)) { g.moveTo(cx, cy + HH); g.lineTo(cx - HW, cy); }
        if (edge(x - 1, y)) { g.moveTo(cx - HW, cy); g.lineTo(cx, cy - HH); }
        g.stroke();
      }
      // higher neighbours behind cast a shadow strip
      for (const [nx, ny, a, b] of [[x - 1, y, [cx - HW, cy], [cx, cy - HH]], [x, y - 1, [cx, cy - HH], [cx + HW, cy]]]) {
        if (!map.inb(nx, ny) || map.hgt[map.I(nx, ny)] <= h) continue;
        g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 7; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke();
      }
    }
    g.restore();
    // a bright lip along the top's front edges where a face drops
    g.strokeStyle = water ? 'rgba(180,230,255,0.35)' : 'rgba(255,240,200,0.18)'; g.lineWidth = 1;
    g.beginPath(); if (sw > 0) { g.moveTo(cx - HW, cy); g.lineTo(cx, cy + HH); } if (se > 0) { g.moveTo(cx, cy + HH); g.lineTo(cx + HW, cy); } g.stroke();
    const behind = Math.min(x > 0 ? map.hgt[map.I(x - 1, y)] : 99, y > 0 ? map.hgt[map.I(x, y - 1)] : 99);
    const col = { x, y, key: x + y + 0.5, img: c, ox: -cx, oy: -cy, h: top, water, occl: h > behind };
    cols.push(col);
    const sx = isoX(x + 0.5, y + 0.5), sy = isoY(x + 0.5, y + 0.5, top);
    bx0 = Math.min(bx0, sx - HW); bx1 = Math.max(bx1, sx + HW); by0 = Math.min(by0, sy - HH - 70); by1 = Math.max(by1, sy + HH + (top - base) * HZ);
  }
  // props: the map's T and r cells, plus a little extra scatter on open ground away from the road
  const put = (x, y, names, scale) => {
    const n = names[Math.floor(rng.next() * names.length)], s = tex.props[n];
    if (!s) return;
    props.push({ x: x + 0.5 + rng.range(-0.08, 0.08), y: y + 0.5 + rng.range(-0.08, 0.08), z: map.hgt[map.I(x, y)], src: s, k: s.k * scale, flip: rng.chance(0.5) });
  };
  for (const p of map.props) put(p.x, p.y, p.big ? T.big : T.small, p.big ? 1 : 0.85);
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    const i = map.I(x, y);
    if (map.kind[i] !== K.GROUND || rng.next() > 0.07) continue;
    let nearRoad = false;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (map.isRoad(x + dx, y + dy)) nearRoad = true;
    if (!nearRoad && !map.posts.some((p) => Math.abs(p.x - x) <= 1 && Math.abs(p.y - y) <= 1)) put(x, y, T.small, 0.75);
  }
  return { cols, props, base, bounds: [bx0, by0, bx1, by1], theme: T };
}
