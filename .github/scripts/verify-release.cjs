async function verifyStagingEvidence({ github, context, sha }) {
  if (!/^[a-f0-9]{40}$/.test(sha || '')) throw new Error('Invalid release commit.');
  const trees = new Map();
  const treeFor = async commit => {
    if (!trees.has(commit)) {
      const { data } = await github.rest.git.getCommit({ ...context.repo, commit_sha: commit });
      trees.set(commit, data.tree.sha);
    }
    return trees.get(commit);
  };
  const candidateTree = await treeFor(sha);
  const deployments = await github.paginate(github.rest.repos.listDeployments, { ...context.repo, environment: 'staging', per_page: 100 });
  for (const deployment of deployments) {
    if (deployment.environment !== 'staging' || deployment.ref !== 'develop' || deployment.task !== 'deploy' ||
      deployment.performed_via_github_app?.slug !== 'github-actions' || !/^[a-f0-9]{40}$/.test(deployment.sha || '')) continue;
    if (await treeFor(deployment.sha) !== candidateTree) continue;
    const statuses = await github.paginate(github.rest.repos.listDeploymentStatuses, { ...context.repo, deployment_id: deployment.id, per_page: 100 });
    if (!['success', 'inactive'].includes(statuses[0]?.state) || !statuses.some(status => status.state === 'success')) continue;
    return { deploymentId: deployment.id, stagingSha: deployment.sha, treeSha: candidateTree };
  }
  throw new Error('No successful staging deployment matches the complete release tree. Deploy and smoke-test this content on develop first.');
}
async function verifyReleasePolicy({ github, context, core }) {
  const pr = context.payload.pull_request;
  let sha;
  if (context.eventName === 'pull_request' && pr.base.ref === 'main') {
    if (pr.head.ref !== 'develop' || pr.head.repo?.full_name !== `${context.repo.owner}/${context.repo.repo}`) throw new Error('Production release PRs must come from develop in this repository.');
    sha = pr.head.sha;
  } else if (context.ref === 'refs/heads/main' && ['push', 'workflow_dispatch'].includes(context.eventName)) {
    sha = context.sha;
  } else {
    core.info('No production promotion in this event.');
    return;
  }
  const evidence = await verifyStagingEvidence({ github, context, sha });
  core.info(`Release tree matches staging deployment ${evidence.deploymentId} (${evidence.stagingSha}).`);
  return evidence;
}
module.exports = { verifyStagingEvidence, verifyReleasePolicy };
