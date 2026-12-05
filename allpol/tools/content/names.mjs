// Name pools for generated people (ARCH §4.2 names.json). Composition: a first name is drawn from
// firstNames[lang][gender][birthDecade]; a surname from lastNames[region][lang] (with the region's
// heritage mix). Region x language x gender x decade is covered by that product.
// All names are common period names; the engine must reject a generated full name that equals a
// real 1979 MP, senator or premier (tests/content checks the pools cannot form any npcs-core name
// with the most common pairings, and the engine re-checks at generation).

export const FIRST = {
  en: {
    m: {
      '1910s': ['Harold', 'Walter', 'Arthur', 'Clarence', 'Ernest', 'Wilfred', 'Herbert', 'Lloyd', 'Gordon', 'Stanley', 'Percy', 'Roy', 'Elmer', 'Alvin', 'Cecil'],
      '1920s': ['Donald', 'Kenneth', 'Ronald', 'Douglas', 'Gerald', 'Russell', 'Lorne', 'Murray', 'Wallace', 'Clifford', 'Howard', 'Norman', 'Glen', 'Verne', 'Ross'],
      '1930s': ['Robert', 'William', 'James', 'David', 'Richard', 'Wayne', 'Bruce', 'Gary', 'Larry', 'Dale', 'Keith', 'Brian', 'Allan', 'Barry', 'Terry'],
      '1940s': ['Michael', 'Dennis', 'Gregory', 'Ronald', 'Randy', 'Rick', 'Doug', 'Paul', 'Peter', 'Stephen', 'Timothy', 'Daniel', 'Gord', 'Ken', 'Rod'],
      '1950s': ['Mark', 'Kevin', 'Scott', 'Jeff', 'Brent', 'Darren', 'Todd', 'Craig', 'Trevor', 'Shawn', 'Glenn', 'Blair', 'Dean', 'Grant', 'Kirk'],
    },
    f: {
      '1910s': ['Mildred', 'Edna', 'Gladys', 'Mabel', 'Ethel', 'Hazel', 'Vera', 'Myrtle', 'Agnes', 'Irene', 'Florence', 'Bessie', 'Muriel', 'Olive', 'Winnifred'],
      '1920s': ['Doris', 'Marjorie', 'Dorothy', 'Jean', 'Shirley', 'Margaret', 'Joyce', 'Audrey', 'Evelyn', 'Lorraine', 'Phyllis', 'Eleanor', 'Betty', 'Norma', 'Jessie'],
      '1930s': ['Barbara', 'Joan', 'Patricia', 'Carol', 'Marilyn', 'Judith', 'Donna', 'Sharon', 'Beverley', 'Elaine', 'Gail', 'Sandra', 'Diane', 'Marlene', 'Lois'],
      '1940s': ['Linda', 'Susan', 'Karen', 'Brenda', 'Wendy', 'Heather', 'Cheryl', 'Debbie', 'Janet', 'Kathy', 'Pam', 'Valerie', 'Marion', 'Lynn', 'Bonnie'],
      '1950s': ['Lori', 'Kim', 'Tracy', 'Lisa', 'Laurie', 'Colleen', 'Dawn', 'Shelley', 'Wanda', 'Kelly', 'Tammy', 'Sheila', 'Robin', 'Jill', 'Joanne'],
    },
  },
  fr: {
    m: {
      '1910s': ['Joseph', 'Albert', 'Émile', 'Ernest', 'Arthur', 'Wilfrid', 'Henri', 'Napoléon', 'Adélard', 'Rosaire', 'Ovila', 'Philippe', 'Alphonse', 'Lucien', 'Omer'],
      '1920s': ['Roger', 'Marcel', 'Gérard', 'Fernand', 'Maurice', 'Roland', 'Rosario', 'Léo', 'Paul-Émile', 'Armand', 'Lionel', 'Raymond', 'Conrad', 'Gaston', 'Laurent'],
      '1930s': ['Jean-Guy', 'Gilles', 'Claude', 'Jacques', 'Yvon', 'Réal', 'Guy', 'Gaétan', 'Jean-Marc', 'Denis', 'Pierre', 'Raynald', 'Bernard', 'Clément', 'Rénald'],
      '1940s': ['Michel', 'André', 'Serge', 'Normand', 'Richard', 'Daniel', 'Alain', 'Luc', 'Réjean', 'Jean-Pierre', 'Mario', 'Robert', 'Marc', 'Sylvain', 'Ghislain'],
      '1950s': ['Stéphane', 'Martin', 'François', 'Éric', 'Benoît', 'Christian', 'Yves', 'Patrice', 'Dany', 'Pascal', 'Carl', 'Mathieu', 'Jocelyn', 'Steve', 'Bruno'],
    },
    f: {
      '1910s': ['Marie-Rose', 'Yvonne', 'Rose-Anna', 'Eugénie', 'Blanche', 'Germaine', 'Bernadette', 'Alice', 'Laurette', 'Albertine', 'Imelda', 'Graziella', 'Florida', 'Léontine', 'Aurore'],
      '1920s': ['Thérèse', 'Rita', 'Jeannine', 'Pierrette', 'Simone', 'Gisèle', 'Lucille', 'Jacqueline', 'Cécile', 'Madeleine', 'Rolande', 'Jeannette', 'Denise', 'Fernande', 'Murielle'],
      '1930s': ['Huguette', 'Monique', 'Nicole', 'Ginette', 'Lise', 'Francine', 'Claudette', 'Micheline', 'Suzanne', 'Louise', 'Colette', 'Raymonde', 'Réjeanne', 'Carmen', 'Yolande'],
      '1940s': ['Diane', 'Johanne', 'Sylvie', 'Danielle', 'Manon', 'Lucie', 'Chantal', 'Hélène', 'Céline', 'Linda', 'Martine', 'Josée', 'Line', 'Carole', 'Ghislaine'],
      '1950s': ['Nathalie', 'Isabelle', 'Julie', 'Nancy', 'Sophie', 'Caroline', 'Brigitte', 'Marie-Claude', 'Annie', 'Mélanie', 'Karine', 'Geneviève', 'Josiane', 'France', 'Hélène'],
    },
  },
};

export const LAST = {
  Atlantic: {
    en: ['MacDonald', 'MacNeil', 'MacIsaac', 'MacKinnon', 'Fraser', 'Chisholm', 'Murphy', 'Walsh', 'Power', 'Kelly', 'Sheehan', 'Pottle', 'Parsons', 'Hiscock', 'Burry', 'Crowell', 'Smeltzer', 'Zinck', 'Ernst', 'Corkum', 'Gallant', 'Arsenault', 'Doucette', 'McInnis', 'Gillis', 'Rafuse', 'Wentzell', 'Hatfield', 'Fudge', 'Snook'],
    fr: ['LeBlanc', 'Cormier', 'Gallant', 'Arsenault', 'Doucet', 'Comeau', 'Thériault', 'Robichaud', 'Boudreau', 'Landry', 'Haché', 'Savoie', 'Daigle', 'Godin', 'Chiasson', 'Richard', 'Poirier', 'Bourque', 'Mallet', 'Cyr'],
  },
  Quebec: {
    en: ['Ross', 'Morrison', 'Campbell', 'Gilmour', 'Lynch', 'O\'Neill', 'Kerr', 'Shaw', 'Cohen', 'Rosenberg', 'Papadakis', 'Iannuzzi', 'Mancini', 'Baxter', 'Hamilton'],
    fr: ['Tremblay', 'Gagnon', 'Roy', 'Côté', 'Bouchard', 'Gauthier', 'Morin', 'Lavoie', 'Fortin', 'Gagné', 'Ouellet', 'Pelletier', 'Bélanger', 'Lévesque', 'Bergeron', 'Leblanc', 'Paquette', 'Girard', 'Simard', 'Boucher', 'Caron', 'Beaulieu', 'Cloutier', 'Dubé', 'Poirier', 'Fournier', 'Lapointe', 'Gosselin', 'Bégin', 'Nadeau'],
  },
  Ontario: {
    en: ['Smith', 'Brown', 'Wilson', 'Campbell', 'Stewart', 'Thompson', 'Anderson', 'Graham', 'Henderson', 'McCallum', 'Wright', 'Elliott', 'Armstrong', 'Kowalski', 'Novak', 'DiCarlo', 'Rossi', 'Ferreira', 'Medeiros', 'Wong', 'Lee', 'Van Dusen', 'DeBoer', 'Hendriks', 'Shewchuk', 'Lahey', 'O\'Brien', 'Pettigrew', 'Truax', 'Bellamy'],
    fr: ['Lalonde', 'Séguin', 'Bisson', 'Charbonneau', 'Lacelle', 'Brunet', 'Larocque', 'Ménard', 'Proulx', 'Racine', 'Sauvé', 'Pilon', 'Leduc', 'Lafrance', 'Bourgon'],
  },
  Prairies: {
    en: ['Peters', 'Friesen', 'Penner', 'Dyck', 'Klassen', 'Hildebrand', 'Wiebe', 'Kowalchuk', 'Hnatiuk', 'Melnyk', 'Shewchuk', 'Bilyk', 'Zelinski', 'Johnson', 'Olson', 'Larson', 'Halvorson', 'Sorensen', 'MacPherson', 'Reid', 'Gibson', 'Schmidt', 'Hoffman', 'Kraus', 'Lindgren', 'Nygaard', 'Sawchuk', 'Tkachuk', 'Fehr', 'Toews'],
    fr: ['Gaudet', 'Préfontaine', 'Lagimodière', 'Chartrand', 'Fournier', 'Gareau', 'Dumont', 'Allard', 'Rivard', 'Bourassa', 'Lavallée', 'Riel-Ménard', 'Champagne', 'Hébert', 'Morin'],
  },
  BC: {
    en: ['Anderson', 'Jensen', 'Lindqvist', 'Hansen', 'McLeod', 'Gill', 'Sandhu', 'Dhaliwal', 'Wong', 'Chan', 'Lam', 'Yamamoto', 'Nakamura', 'Russo', 'Bianchi', 'Fletcher', 'Pritchard', 'Holloway', 'Kingsley', 'Barker', 'Whitfield', 'Morrow', 'Kerr', 'Stroud', 'Dunsmore'],
    fr: ['Brassard', 'Leclerc', 'Martel', 'Ouimet', 'Robitaille', 'Daoust', 'Bérubé', 'Lemieux', 'Lacasse', 'Vachon'],
  },
  North: {
    en: ['Sinclair', 'Mackenzie', 'Firth', 'Norn', 'Johnson', 'Cooper', 'Lafferty', 'Pokiak', 'Nerysoo', 'Kakfwi-Ross', 'Erasmus-Hill', 'Blake', 'Gordon', 'McDonald', 'Tetlichi-Moore'],
    fr: ['Beaulieu', 'Lafferty', 'Mercredi', 'Bouvier', 'Larocque', 'Mandeville', 'Lafleur', 'Tourangeau', 'Villeneuve', 'Boucher'],
  },
};

/** Generator stand-in rules (ARCH §4.2 npc-generator.json; DESIGN §11.2, design-npcs-narrative §1.4). */
export const GENERATOR = {
  ageDist: { kind: 'normal', mean: 49, sd: 9, min: 25, max: 80, note: 'MPs and riding notables in 1979' },
  womenShare: { mp: 0.035, ridingNotable: 0.25, staff: 0.6, reporter: 0.25, note: 'ten of 282 MPs were women in 1979 (3.5%); riding staff and secretaries skew female for the period' },
  hookWeights: { ambition: 0.40, cause: 0.20, grievance: 0.15, secret: 0.15, eccentric: 0.10 },
  hookExamples: {
    ambition: ['wants the riding nomination when the MP moves up', 'wants a parliamentary secretary post', 'wants to be mayor'],
    cause: ['the hospital wing', 'Petro-Canada stays public', 'French services at the post office', 'boat-people sponsorship', 'the branch line'],
    grievance: ['passed over for the riding presidency', 'lost a contract to a Liberal firm in 1974', 'the 1979 nomination meeting was rigged'],
    secret: ['owes money at the track', 'a brother-in-law on the riding payroll', 'quietly a Liberal donor in 1974'],
    eccentric: ['collects Diefenbaker memorabilia', 'writes letters to the editor under three names', 'has never missed a curling bonspiel'],
  },
  traitCount: [2, 3],
  traitPool: ['Ambitious', 'Loyalist', 'Maverick', 'Clubbable', 'Cautious', 'Proud', 'Honest broker', 'Policy wonk', 'Showboat', 'Machine pol', 'Bilingual champion', 'Western alienated', 'Old Tory/Old Grit', 'Gossip', 'Grudge-holder', 'Gambler', 'Tired', 'Leaker', 'Drinker', 'Vain', 'Plotter', 'Fixer', 'Forgiving'],
  factionTraitKeys: { PC: ['Red Tory', 'Western populist', 'Bay Street'], LIB: ['Trudeau loyalist', 'Turnerite', 'Western Liberal'], NDP: ['Labour', 'Waffle remnant', 'Agrarian'], SC: ['Créditiste populist'] },
  traitsForbiddenForReal: ['Drinker', 'Leaker', 'Gossip', 'Vain', 'Plotter'],
  ideology: {
    partyMeans: {
      PC: { econ: 30, fed: 35, quebec: -5, energy: 40, social: 20, continental: 25 },
      LIB: { econ: -5, fed: -40, quebec: -50, energy: -35, social: -10, continental: -20 },
      NDP: { econ: -65, fed: -10, quebec: -15, energy: -60, social: -40, continental: -60 },
      SC: { econ: 10, fed: 55, quebec: 25, energy: 0, social: 55, continental: 0 },
      OTH: { econ: 0, fed: 0, quebec: 0, energy: 0, social: 0, continental: 0 },
    },
    regionalOffsets: {
      Prairies: { energy: 30, fed: 15 }, BC: { energy: 30, fed: 15 }, Quebec: { quebec: 20, fed: 15 },
      Atlantic: { econ: -10, fed: -10 }, Toronto: { social: -15 },
    },
    sd: 15,
    range: [-100, 100],
    axes: { econ: 'left (−) to right (+)', fed: 'centralist (−) to provincial rights (+)', quebec: 'federalist (−) to nationalist (+)', energy: 'national pricing (−) to producer pricing (+)', social: 'liberal (−) to conservative (+)', continental: 'nationalist (−) to continentalist (+)' },
    note: 'all values est (design)',
  },
  stats: { mean: 45, sd: 14, min: 5, max: 90, keys: ['debate', 'organization', 'media', 'policy', 'fundraising', 'integrity', 'profile', 'health'] },
  standIns: {
    purpose: 'Fictional stand-ins replace real people when a real figure is displaced (the player\'s riding), dies off-track, or a slot needs a person history did not supply (DESIGN §3.3 displacement, §11.7).',
    idPattern: 'gen_NNNN',
    rules: [
      'A stand-in for a real person\'s slot follows the real-person constraints: no secret, no hiddenRole, hook drawn from ambition, cause, grievance or eccentric only.',
      'A stand-in never shares a full name with any real 1979 MP, senator, premier or cabinet member (checked against npcs-mps.json and npcs-core.json).',
      'A stand-in inherits the slot\'s party, province, region and language; ideology is the party mean plus regional offset plus noise.',
      'A stand-in is never described as the real person, a relative of a real person or a replacement for one in prose.',
      'The real 1979 winner of the player\'s riding does not exist in this world; the player\'s seat needs no stand-in.',
    ],
    hookWeights: { ambition: 0.45, cause: 0.25, grievance: 0.18, eccentric: 0.12 },
    secretsAllowed: false,
    hiddenRoleAllowed: false,
  },
  conf: 'est',
};
