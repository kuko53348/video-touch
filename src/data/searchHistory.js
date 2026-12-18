const normalizeQuery = (query) => String(query || '').trim();

export const recordSearch = (state, input) => {
  const query = normalizeQuery(input);
  if (!query) return { ...state };

  const history = Array.isArray(state.history) ? state.history : [];
  return {
    query,
    history: [
      query,
      ...history.filter((item) => normalizeQuery(item).toLowerCase() !== query.toLowerCase()),
    ],
  };
};

export const selectSearch = (state, input) => ({
  ...state,
  query: normalizeQuery(input),
});

export const clearSearchHistory = (state) => ({
  ...state,
  history: [],
});
