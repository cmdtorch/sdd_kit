# Verification Plan

## Scenario coverage

| Capability | Requirement | Scenario | Level | Critical | Test data / setup | Manual reason |
|---|---|---|---|---|---|---|
| checks/delta-specs | Scenario names are unique within a capability | Name used twice | integration | no | temporary project with a main spec of capability `orders` holding "Export starts" and a change whose delta ADDs a requirement with the same scenario name; `check-specs` run as a function | — |
| checks/delta-specs | Scenario names are unique within a capability | A renamed requirement keeps its scenario names | integration | yes | same project; main spec requirement "Pinned to 1.0" with two scenarios; delta with `## RENAMED Requirements` FROM/TO and `## MODIFIED Requirements` "Pinned to 2.0" with the same two scenarios | — |
| checks/delta-specs | Scenario names are unique within a capability | A rename alone keeps the scenarios taken | integration | yes | same project; delta with `## RENAMED Requirements` only and an ADDED requirement reusing a scenario name of the renamed one | — |

## Exclusions

| Capability | Scenario | Reason |
|---|---|---|
| — | — | None. |

## Requirement trace

| Capability | Requirement | Sources |
|---|---|---|
| checks/delta-specs | Scenario names are unique within a capability | [desc] |

## Environment

- Node.js and the repository's test helpers only.
- Running application: no
