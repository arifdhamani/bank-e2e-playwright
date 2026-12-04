// Used only by `playwright merge-reports`. The visual job runs inside the Playwright Docker image, so its
// blob report has a different absolute test path than the other jobs; a shared testDir lets them merge.
export default {
  testDir: 'tests',
  reporter: [['html', { open: 'never' }]],
};
