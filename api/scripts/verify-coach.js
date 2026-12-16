const { Chess } = require('chess.js');
const { coachExplainInput } = require('../dist/coach/coach-input');
const { CoachService } = require('../dist/coach/coach.service');
const { ask } = require('../dist/coach/llm-pool');

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function main() {
  const chess = new Chess();
  const fenBefore = chess.fen();
  const played = chess.move('e4').san;
  const fenAfter = chess.fen();
  assert(played === 'e4', 'Chess.js did not produce expected SAN');

  const valid = coachExplainInput.safeParse({
    gameId: '00000000-0000-4000-8000-000000000001',
    fen: fenBefore,
    played: 'e4',
    best: 'd4',
    evalBefore: 0.2,
    evalAfter: -0.3,
    lang: 'ru',
  });
  assert(valid.success, 'Valid coach request was rejected');

  const invalidLang = coachExplainInput.safeParse({ ...valid.data, lang: 'fr' });
  assert(!invalidLang.success, 'Unsupported language was accepted');

  const service = new CoachService({}, {});
  const base = { fen: fenBefore, played: 'e4', best: 'd4', evalBefore: 0.2, evalAfter: -0.3, gameId: valid.data.gameId };
  service.verifyHistoryAndMoves(['e4'], { ...base, lang: 'ru' });
  service.verifyHistoryAndMoves(['e4', 'e5'], { ...base, fen: fenAfter, played: 'e5', best: 'd5', lang: 'en' });

  let rejected = false;
  try {
    service.verifyHistoryAndMoves(['e4'], { ...base, played: 'e5', lang: 'en' });
  } catch {
    rejected = true;
  }
  assert(rejected, 'Invalid played move was accepted');

  assert(service.template({ ...base, lang: 'ru' }).includes('Ход'), 'Russian template missing');
  assert(service.template({ ...base, lang: 'uz' }).includes('yurishi'), 'Uzbek template missing');
  assert(service.template({ ...base, lang: 'en' }).includes('was weak'), 'English template missing');

  delete process.env.GROQ_API_KEY;
  delete process.env.GEMINI_API_KEY;
  delete process.env.CF_API_TOKEN;
  assert(await ask('system', 'facts only', 'ru') === null, 'Provider fallback should be null without keys');
  assert(fenAfter.includes(' b '), 'Chess.js position replay check failed');

  console.log('Coach verification passed');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
