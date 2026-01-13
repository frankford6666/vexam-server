// Helper function to parse JSON fields in game objects
export function parseGameJsonFields(game) {
  if (!game) return game;
  
  return {
    ...game,
    genres: parseJsonField(game.genres),
    tags: parseJsonField(game.tags),
    screenshots: parseJsonField(game.screenshots),
  };
}

// Parse a single JSON field
function parseJsonField(field) {
  if (!field) return [];
  if (Array.isArray(field)) return field;
  try {
    return JSON.parse(field);
  } catch {
    return [];
  }
}

// Parse multiple games
export function parseGamesJsonFields(games) {
  if (!games) return games;
  return games.map(parseGameJsonFields);
}
