import { Chess } from 'chess.js';

export type GambitSide = 'white' | 'black';
export type GambitLevel = 'beginner' | 'intermediate' | 'advanced';

export type GambitCatalogEntry = {
  slug: string;
  name: string;
  moves: string[];
  san: string[];
  side: GambitSide;
  level: GambitLevel;
  formalGambit: boolean;
  description: string;
  positions: string[];
};

const catalog: Omit<GambitCatalogEntry, 'san' | 'positions'>[] = [
  { slug: 'kings-gambit', name: "King's Gambit", moves: ['e4', 'e5', 'f4'], side: 'white', level: 'beginner', formalGambit: true, description: 'White offers the f-pawn to challenge the centre and open lines for development.' },
  { slug: 'evans-gambit', name: 'Evans Gambit', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'b4'], side: 'white', level: 'intermediate', formalGambit: true, description: 'White sacrifices a b-pawn to accelerate development.' },
  { slug: 'danish-gambit', name: 'Danish Gambit', moves: ['e4', 'e5', 'd4', 'exd4', 'c3'], side: 'white', level: 'beginner', formalGambit: true, description: 'White offers central pawns for quick piece activity.' },
  { slug: 'scotch-gambit', name: 'Scotch Gambit', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Bc4'], side: 'white', level: 'intermediate', formalGambit: true, description: 'White sacrifices a pawn for rapid development and attacking chances.' },
  { slug: 'vienna-gambit', name: 'Vienna Gambit', moves: ['e4', 'e5', 'Nc3', 'Nf6', 'f4'], side: 'white', level: 'beginner', formalGambit: true, description: 'White challenges Black with a kingside pawn sacrifice.' },
  { slug: 'latvian-gambit', name: 'Latvian Gambit', moves: ['e4', 'e5', 'Nf3', 'f5'], side: 'black', level: 'advanced', formalGambit: true, description: 'Black immediately attacks the central pawns and seeks open lines.' },
  { slug: 'smith-morra-gambit', name: 'Smith-Morra Gambit', moves: ['e4', 'c5', 'd4', 'cxd4', 'c3'], side: 'white', level: 'intermediate', formalGambit: true, description: 'White offers a central pawn against the Sicilian for development.' },
  { slug: 'queens-gambit', name: "Queen's Gambit", moves: ['d4', 'd5', 'c4'], side: 'white', level: 'beginner', formalGambit: false, description: 'A formal gambit name: the offered pawn may be recovered or declined.' },
  { slug: 'blackmar-diemer-gambit', name: 'Blackmar-Diemer Gambit', moves: ['d4', 'd5', 'e4', 'dxe4', 'Nc3', 'Nf6', 'f3'], side: 'white', level: 'advanced', formalGambit: true, description: 'White sacrifices a pawn to open the e-file and attack.' },
  { slug: 'staunton-gambit', name: 'Staunton Gambit', moves: ['d4', 'f5', 'e4'], side: 'white', level: 'intermediate', formalGambit: true, description: 'White immediately challenges Black after the Dutch Defence.' },
  { slug: 'budapest-gambit', name: 'Budapest Gambit', moves: ['d4', 'Nf6', 'c4', 'e5'], side: 'black', level: 'intermediate', formalGambit: true, description: 'Black offers a pawn to open active attacking play.' },
  { slug: 'benko-gambit', name: 'Benko Gambit', moves: ['d4', 'Nf6', 'c4', 'c5', 'd5', 'b5'], side: 'black', level: 'intermediate', formalGambit: true, description: 'Black gives queenside pawns for enduring open files.' },
  { slug: 'albin-countergambit', name: 'Albin Countergambit', moves: ['d4', 'd5', 'c4', 'e5'], side: 'black', level: 'intermediate', formalGambit: true, description: 'Black immediately counterattacks White in the queen-pawn game.' },
  { slug: 'englund-gambit', name: 'Englund Gambit', moves: ['d4', 'e5'], side: 'black', level: 'beginner', formalGambit: true, description: 'Black offers a pawn in an uncommon but direct counterattack.' },
];

function expand(entry: Omit<GambitCatalogEntry, 'san' | 'positions'>): GambitCatalogEntry {
  const chess = new Chess();
  const san: string[] = [];
  const positions = [chess.fen()];
  for (const moveText of entry.moves) {
    const move = chess.move(moveText);
    san.push(move.san);
    positions.push(chess.fen());
  }
  return { ...entry, san, positions };
}

export const gambitCatalog: GambitCatalogEntry[] = catalog.map(expand);
