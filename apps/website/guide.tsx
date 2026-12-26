import './studio.css'
import { BookOpen, CircleDot, CirclePlus, GitPullRequest, ChevronRight } from 'lucide-react'
import { Code, repository } from './common'

function ContributionLinks() {
  if (!repository)
    return (
      <p>
        Start in your local checkout with <code>CONTRIBUTING.md</code>. If you use a coding agent, give
        it <code>AGENTS.md</code> and <code>docs/ai-contributions.md</code>.
      </p>
    )
  return (
    <>
      <div className="contribution-links">
        <a
          className="button primary"
          href={repository + '/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22'}
        >
          <CircleDot size={17} aria-hidden /> Good first issues
        </a>
        <a className="button" href={repository + '/issues/new/choose'}>
          <CirclePlus size={17} aria-hidden /> Open an issue
        </a>
        <a className="button" href={repository + '/pulls'}>
          <GitPullRequest size={17} aria-hidden /> Pull requests
        </a>
      </div>
      <p>
        <a href={repository + '/blob/main/CONTRIBUTING.md'}>Contribution guide</a> ·{' '}
        <a href={repository + '/blob/main/docs/ai-contributions.md'}>AI contribution guide</a>
      </p>
    </>
  )
}

export default function Guide({ page }: { page: string }) {
  const contribute = page === 'contribute'
  return (
    <article className="guide prose">
      <div className="eyebrow">
        {contribute ? <GitPullRequest size={16} /> : <BookOpen size={16} />}Open Mechanics
      </div>
      {page === 'github' ? (
        <>
          <h1>GitHub repository</h1>
          {repository ? (
            <>
              <p>Browse the source, read the tests or fork the project to try a change.</p>
              <a className="button primary" href={repository}>
                View repository <ChevronRight size={16} />
              </a>
            </>
          ) : (
            <>
              <p>
                This local preview has no GitHub repository configured. Open a module to read its source
                and integration example.
              </p>
              <a className="button primary" href="#/">
                Browse modules <ChevronRight size={16} />
              </a>
            </>
          )}
          <a href="#/contribute">Contribute a module</a>
        </>
      ) : contribute ? (
        <>
          <h1>Contribute a module</h1>
          <p>
            Pick a mechanic you can demonstrate in one scene. Search the <a href="#/">library</a> for
            similar work and explain what your version adds.
          </p>
          <ContributionLinks />
          <h2>1. Create a branch</h2>
          <p>
            {repository ? (
              <>
                <a href={repository + '/fork'}>Fork the repository</a>, clone your fork and open its root
                directory.
              </>
            ) : (
              'Open the project root.'
            )}{' '}
            Use Node 24.14 or newer. Review the lockfile and replace <code>github-login</code> with your
            GitHub username.
          </p>
          <Code
            value={
              'git switch -c module/orbit-marker\nnode scripts/lock.ts\nnpm ci --ignore-scripts\nnpm run om -- create-module orbit-marker --category utility --author github-login'
            }
          />
          <h2>2. Implement and demonstrate</h2>
          <p>
            Edit <code>modules/utility/orbit-marker/</code>. Keep reusable behavior in{' '}
            <code>index.ts</code>, include a small consumer in <code>example.ts</code> and mount a real
            interaction in <code>demo.ts</code>. Describe the controls, settings and limitations in{' '}
            <code>manifest.json</code>. Use original MIT code and credit each asset.
          </p>
          <h2>3. Verify the behavior</h2>
          <p>
            Replace the sample test in <code>index.test.ts</code>. Cover the main action, reset and
            cleanup.
          </p>
          <Code value={'npx playwright install chromium\nnpm run verify\nnpm run dev'} />
          <p>
            Review the generated page, try the controls with different settings and test installation
            into a separate Three.js app. Include measured results and limitations in your pull request.
          </p>
          <h2>4. Request review</h2>
          <p>
            Submit one focused pull request with steps to try the demo. A maintainer reviews code,
            accessibility, permissions, licenses and dependencies before merge and publication.
          </p>
          <a href="./registry/schema.json">Manifest schema</a>
        </>
      ) : page === 'docs' ? (
        <>
          <h1>Documentation</h1>
          <p>
            Open Mechanics is a library of editable TypeScript modules for Three.js. Run the local CLI
            from this checkout with Node 24. No package registration or account is needed.
          </p>
          <h2>Find a module</h2>
          <Code
            value={
              'npm ci --ignore-scripts\nnpm run om -- list\nnpm run om -- search water\nnpm run om -- info rope-swing'
            }
          />
          <h2>Install into an app</h2>
          <p>
            Replace <code>../my-app</code> with the path to your Three.js project. Review planned changes
            before applying them. The installer adds the requested source and dependencies under{' '}
            <code>src/open-mechanics</code>.
          </p>
          <Code
            value={
              'npm run om -- add stylized-water@0.1.0 --project ../my-app --dry-run\nnpm run om -- add stylized-water@0.1.0 --project ../my-app\nnpm --prefix ../my-app install --ignore-scripts\nnpm run om -- check --project ../my-app'
            }
          />
          <p>
            Use the module page’s example with the installed paths. Commit{' '}
            <code>open-mechanics.lock.json</code> and the app’s npm lock. Edited source is protected from
            overwrites.
          </p>
          <h2>Combine movement</h2>
          <p>
            In the <a href="#/playground">playground</a>, enable extensions and export a preset. One
            controller owns input, time, collisions and the camera. Climbing takes priority over
            swimming, then the rope. Jumping modifies normal locomotion.
          </p>
          <Code value={'npm run om -- add --config ./playground.json --project ../my-app'} />
          <p>
            Read the exact versions and parameters from the preset when constructing each module.
            Settings travel with the preset. The demonstration world and camera placement belong to your
            app.
          </p>
          <h2>Revisit an earlier revision</h2>
          <p>
            Open Revision history below a module’s install command. Each snapshot lists the semantic
            version, Git commit, date and affected files. An untagged snapshot is a development revision.
            A full local clone gives the CLI access to earlier versions.
          </p>
          <Code value="npm run om -- history rope-swing" />
          <h2>Character rigs</h2>
          <p>
            Switch between Explorer and Capsule rig during play. The controller keeps its physics state.
            Pass your own Three.js model to <code>createCharacterRig</code>, map animation clips to
            movement states and name attachment points for the rope or equipment. See docs/characters.md
            for rig setup and asset ownership.
          </p>
          <h2>Rendering and test results</h2>
          <p>
            Gameplay needs WebGL 2 and WebAssembly. Stylized Water uses Three.js WebGPURenderer and TSL
            with WebGL 2 fallback. Both water modules are visual effects. A check badge indicates the
            automated test suite and Chromium smoke checks passed for this revision. All initial modules
            are experimental.
          </p>
          <h2>Static registry</h2>
          <p>
            <a href="./registry/index.json">Catalog</a> ·{' '}
            <a href="./registry/dependencies.json">Dependencies</a> ·{' '}
            <a href="./registry/schema.json">JSON Schema</a>
          </p>
          <a className="button" href="#/contribute">
            Contribution guide <ChevronRight size={16} />
          </a>
        </>
      ) : (
        <>
          <h1>Page not found</h1>
          <a href="#/">Explore modules</a>
        </>
      )}
    </article>
  )
}
