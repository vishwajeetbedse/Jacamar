fetch('/api/status')
  .then((response) => response.json())
  .then((status) => {
    const element = document.getElementById('status');
    element.textContent = status.hasToken
      ? 'Connected to live GitHub GraphQL mode.'
      : 'GITHUB_TOKEN is unset. Export GITHUB_TOKEN to enable live discovery.';
    if (status.readOnly) {
      element.textContent += ' Public mode is read-only; saved data is disabled.';
    }
    if (status.sourceUrl && /^https?:\/\//.test(status.sourceUrl)) {
      document.getElementById('source-link').href = status.sourceUrl;
    }
  });
