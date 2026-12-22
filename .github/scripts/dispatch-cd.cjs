module.exports = async function dispatchCd({ github, context, core }) {
  const branch = context.ref.replace(/^refs\/heads\//, '');
  if (context.eventName !== 'push' || !['develop', 'main'].includes(branch)) throw new Error('Automatic CD is limited to pushes on develop or main.');
  if (!/^[a-f0-9]{40}$/.test(context.sha) || !Number.isSafeInteger(context.runId)) throw new Error('Invalid CI identity.');
  const { data } = await github.rest.git.getRef({ ...context.repo, ref: `heads/${branch}` });
  if (data.object.sha !== context.sha) {
    core.info('CD not requested: this CI commit is no longer the branch HEAD.');
    return false;
  }
  await github.rest.actions.createWorkflowDispatch({
    ...context.repo, workflow_id: 'cd.yml', ref: branch,
    inputs: { ci_run_id: String(context.runId), expected_sha: context.sha },
  });
  core.info(`CD requested for ${branch} at ${context.sha}; CD independently verifies the completed CI run.`);
  if (core.summary) await core.summary.addHeading('CD requested').addRaw(
    `\n- Branch: ${branch}\n- Commit: ${context.sha}\n- CI: ${context.serverUrl}/${context.repo.owner}/${context.repo.repo}/actions/runs/${context.runId}\n- CD validates this CI run before accessing deployment secrets.\n`,
  ).write();
  return true;
};
