# Token Replay

**[Try Token Replay in your browser →](https://flikconnect.com/token-replay)** No installation required.

**When does a higher input price give you a lower bill?** Compare the same text workload across providers with and without prompt caching. Bring three token counts and a rate card, or use an AntSeed catalog.

Runs locally with Node.js 22.16+ and no dependencies. No prompt logs, API keys, wallet or network access needed.

## Try it in 10 seconds

From this folder, run the fictional example.

```sh
node replay.mjs rates.json example-chat 1000000 100000 800000
```

| Provider | No cache | 80% of input cached |
| --- | ---: | ---: |
| Seller A | $1.40 | $1.24 |
| Seller B | $2.40 | **$0.88** |

Seller B charges twice as much for regular input. Its cached rate is low enough to win once **58.8%** of the input is cached. Change the last argument to `300000` and watch the ranking flip.

## Compare your own workload

Copy [rates.json](./rates.json) and replace the fictional prices with USD per million tokens for the same text model. Use aggregate counts from your usage dashboard. The arguments after the model are **total input including cache hits**, **output**, then **cached input**. If your dashboard reports uncached input separately, add the hits to it first.

Each estimate is `((input − hits) × inputRate + hits × cachedRate + output × outputRate) / 1,000,000`. A missing cached rate shows as unknown when you model hits. The switch point appears for two comparable offers whose costs cross between 0% and 100%.

## Compare AntSeed sellers

Run `node replay.mjs --demo` to see the [sample catalog](./demo.json). With a running local AntSeed buyer, replace the example model below with an exact text model ID from your [buyer catalog](https://antseed.com/docs/api/routing/).

```sh
curl -fsS http://127.0.0.1:8377/v1/models |
  node replay.mjs - glm-5.3 1000000 100000 800000
```

Only curl reads your local catalog. The script compares paid token prices in the snapshot. It skips free tiers, unit billing and invalid offers. Any seller can appear, including [Flik Connect](https://flikconnect.com/), which maintains this tool and sells inference. No seller gets a preference.

This estimates costs under the same cache assumptions for each seller. Cache hits may change when you switch providers. Cache writes, tiered rates, non-text charges and fees are outside the estimate. The tool neither checks eligibility nor changes routing. Always check the current quote and provider terms.

## Contribute

Run `node --test replay.test.mjs`. A useful first contribution is a synthetic rate card or a test for an unsupported pricing rule. Keep real prompts, logs and credentials out of issues and commits.
