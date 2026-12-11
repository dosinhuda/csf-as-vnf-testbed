# CSF-as-VNF testbed

Testbed software, raw data and analysis scripts for the paper "CSF-Aware Network QoS and Containerized Common Service Functions for Multitenant oneM2M over 5G Edge Networks" by Do Sinh, Faculty of Information Technology, Nguyen Tat Thanh University, Ho Chi Minh City, Vietnam. Manuscript version 8.0 was submitted to EAI Endorsed Transactions on Internet of Things on 11 December 2026 (submission 17109). Version 8.0 is a shortened form of version 6.4 and uses only data already in this repository; see the section "Version 8.0". Earlier versions, ver 6.1 to 6.3, had the title "... over SD-Core". The section "Version 6.4" at the end describes the new series of measurements. The section "Journal version 6" describes the two earlier series, which version 6.4 still uses.

The repository has two parts:

- A discrete-event simulator of the architecture (four configurations B0, B1, B2 and P, five scenarios, validation against queueing formulas).
- Scripts for a first-stage testbed with SD-Core 5.0 (Aether OnRamp), UERANSIM and a oneM2M CSE on one Ubuntu 22.04 server. Two CSEs are supported: ACME and Eclipse OM2M 1.5.0.

## Layout

| Path | Content |
|---|---|
| `sim/` | Simulator (`core.js`, `model.js`), Algorithm 1 and rule counts (`rules.js`), validation, scenarios, runner, summaries and figures |
| `deploy/controller/` | CSF-QoS controller (Algorithm 1), SD-Core slice files `slice-b0.json` and `slice-p.json` |
| `deploy/k8s/` | Kubernetes manifests: ACME CSE and five CSF-group CNFs (stage 1) |
| `deploy/ingress/` | CNF forwarder used in stage 1, and the Mca/Mcc ingress router |
| `deploy/fabric/` | Fabric entries of Algorithm 1 with Linux tc on the N6 interface; Open vSwitch queue setup |
| `deploy/loadgen/` | oneM2M HTTP load generator and CSV analyzer |
| `deploy/onramp/` | Aether OnRamp inventory and variables used on the testbed, and a UE configuration |
| `deploy/*.sh` | Experiment runner, UE restart, core reset and port probe |
| `results/sim/` | Simulation results, summary and validation |
| `results/testbed/` | Raw CSV files of the testbed runs (20 with ACME, prefix `OM2M-` for 20 with OM2M) and their aggregates |
| `results/fig/` | Figures of the paper (SVG and PNG) |
| `tools/` | SVG and PDF to PNG converters (macOS JXA) |

## Simulation

Node.js 14 or later, no dependencies.

```bash
node sim/validate.js      # check the simulator against Cobham and Erlang C
node sim/run.js 5         # all scenarios, 5 seeds; writes results/sim/results.json
node sim/summary.js       # writes results/sim/summary.md
node sim/charts.js        # writes figures to results/fig/
```

All parameters in `sim/model.js` (`PARAMS`) are modeling assumptions. They have not been calibrated on the testbed.

## Testbed

See `deploy/README.md` (Vietnamese) for the full procedure and the notes taken during installation. The short version:

1. Install Kubernetes, SD-Core and UERANSIM with Aether OnRamp, using `deploy/onramp/` as a reference for `hosts.ini` and `vars/main.yml`.
2. Run one UE container per tenant. The UE must not share the network namespace of the host.
3. Deploy `deploy/k8s/stage1.yaml` and the output of `deploy/k8s/stage1-cnfs.sh`.
4. Load `deploy/controller/slice-b0.json` with `deploy/reset-core.sh`, then switch the fabric entries on or off with `deploy/fabric/tc-fabric.sh`.
5. Run `deploy/run-exp.sh <name> S1|S2 60` and aggregate with `node sim/aggregate-testbed.js`.
6. To use Eclipse OM2M instead of ACME, run the OM2M IN-CSE on the host (port 8080), apply `CSE_KIND=om2m deploy/k8s/stage1-cnfs.sh`, scale the ACME deployment to 0, and set `CSE_KIND=om2m` for `run-exp.sh`. Aggregate with `node sim/aggregate-testbed.js OM2M-`.

## Known limitations

- SD-Core 5.0: with several application filtering rules in one slice, the UPF gives each uplink PDR its own TEID, while the gNB knows one TEID per session. Only the class of the first PDR carries traffic. The testbed therefore keeps one rule in the UPF and applies per-class policing in the fabric (tc).
- ACME handles about 37 content-instance creations per second with notifications. Testbed loads are scaled down accordingly.
- Stage 1 keeps all CSF processing in one ACME instance; the five CNFs only forward and mark DSCP.
- Eclipse OM2M 1.5.0 is not thread-safe for concurrent content-instance creations (a shared static SimpleDateFormat in `org.eclipse.om2m.commons`). It returns internal errors from about 4 concurrent clients and stops answering under flooding. It also returns 404 for the hierarchical path to `la`; the load generator reads `la` by resource identifier in OM2M mode.
- `deploy/onramp/ue-t0.yaml` holds the default test subscriber key and OPc shipped with Aether OnRamp. They are test values, not credentials of a real network.

## License

Copyright (C) 2026 Do Sinh

This program is free software: you can redistribute it and/or modify it under the terms of the GNU Affero General Public License as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version. <!-- qtv:bo-qua -->

This program is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU Affero General Public License in [LICENSE](LICENSE) for more details. <!-- qtv:bo-qua -->

SPDX-License-Identifier: AGPL-3.0-or-later

The following files come from other projects and stay under the license of those projects, not the AGPL. The license texts are in [LICENSES](LICENSES).

- `deploy/om2m/filtergroup-null-ty.diff`: changes to Eclipse OM2M, Eclipse Public License 2.0
- `deploy/onramp/hosts.ini`: modified from hosts.ini of Aether OnRamp, Apache License 2.0
- `deploy/onramp/onramp-changes.diff`: changes to Aether OnRamp, Apache License 2.0
- `deploy/onramp/ue-t0.yaml`: modified from deps/ueransim/config/custom-ue.yaml of Aether OnRamp, Apache License 2.0
- `deploy/onramp/vars-main.yml`: modified from vars/main.yml of Aether OnRamp, Apache License 2.0

## Citation

D. Sinh, "CSF-Aware Network QoS and Containerized Common Service Functions for Multitenant oneM2M over 5G Edge Networks," submitted to EAI Endorsed Transactions on Internet of Things (submission 17109), Dec. 2026. The citation will be updated when the paper is published.

## Journal version (stage 2)

The stage-2 testbed splits the CSE code itself into five CNFs:

- `deploy/csf-cse/csf-cse.js` runs either as one process (`ROLE=mono`) or as one CNF per CSF group (`ROLE=regsec|subnot|dmr|dmg|misc`). In split mode, the CNFs talk through six primitives over HTTP/JSON on port 9100: access, policy, event, query, get and entity. `csf-cse.sh` prints the Kubernetes manifests.
- `deploy/fabric/tc-fabric2.sh` emulates a shared 20Mbit/s fabric link with three priority classes and per-tenant policers on the N6 interface.
- `deploy/run-exp2.sh` runs one experiment, and `deploy/p3-chain.sh` runs the full series: S1 to S4 and H2 for B0, B2 and P, five runs each, followed by S5.
- `deploy/calib/` measures processor time per operation on the host.
- `deploy/controller/s4-controller.js` resizes the processor limit of a CNF in place.
- `sim/aggregate-stage2.js`, `sim/calibrate-stage2.js` and `sim/charts-stage2.js` aggregate the runs, calibrate the model and draw the figures.

Raw results are in `results/testbed2/` and figures in `results/fig-v4/`.

## Predictive scaling from service-layer declarations (paper 1)

- `deploy/csf-cse/csf-cse.js` stores `activityPatternElements` (`ape`) on AEs and supports AE retrieval, AE discovery at the CSE base and subscription discovery; DMR reports the number of events in flight (`evq`).
- `deploy/loadgen/onem2m-loadgen.js`: `--t0` (synchronized start), `--announce` (declare the run's load windows in `ape`), `--hint-shift` (declare late).
- `deploy/controller/p1-controller.js`: static, history (Holt) and hint modes; in-place resize of CNF processor limits.
- `deploy/p1/run-p1.sh`, `deploy/p1/p1-chain.sh`, `deploy/p1/power-cores.sh`: one run, the full series and the package-power model.
- `sim/aggregate-p1.js`, `sim/charts-p1.js`: aggregation and figures. Raw results are in `results/testbed-p1/`, figures in `results/fig-p1/`.

### Version 2.0: user plane, cluster and declared data size

- `deploy/controller/p1-controller.js --upf lo:hi` also resizes the `bessd` container of the SD-Core UPF (pod `upf-0`, namespace `aether-5gc`): `lo` cores outside declared windows, `hi` cores from the lead time before a window. Requests and limits are set together.
- `deploy/controller/p1-controller.js --misread` divides the declared `dataSizeIndicator` by the total length of all windows in the 10min horizon, a wrong reading of the attribute.
- `deploy/p1/upf-map.sh` measures package power, ping and HTTP latency through the UPF at seven processor limits of `bessd`.
- `deploy/p1/p1-chain2.sh` runs P, PU1 (`--upf 1:2`) and PU03 (`--upf 0.3:2`) in S3 and S1, and PM (`--misread`) in S1, five runs each. Run directories carry the prefix `x-`.
- `sim/cluster-sim.js` simulates one day of a cluster with 250 split CSEs of four tenants, from the measured costs per operation and package power. It covers policies B1, B3 and P and the wrong readings PD (per day) and PK (kilobits). Results are in `results/cluster/`.
- `sim/charts-p1x.js` draws Fig 6 (UPF map) and Fig 7 (cluster).

Raw results of version 2.0 are in `results/testbed-p1x/raw/`, the UPF map in `results/testbed-p1x/upf-map.csv`, and aggregates in `results/testbed-p1x/aggregate-p1x.json`.

## Journal version 6 (two series of measurements on three servers)

Version 6 of the paper reports two series of testbed runs. The first series (two-by-two design B0, B2, B3, P in S2, S3, S7, and the monolithic cases of S8) is in `data/testbed-vong2.tgz`. The second series (pooled CSE, framed binding, quotas, load levels, 8 and 16 tenants, DMG modes, S8 with police-ack, three servers, migration) is in `data/testbed-vong3.tgz`. Each run directory holds one CSV per tenant (`t<i>.csv`: send time, operation, tenant, latency in ms, status), CNF metrics, pod placement and the tc counters.

- `deploy/csf-cse/csf-cse.js`: the CSE. `ROLE=mono`, one CNF per group, or `ROLE=dmrsub` for the pooled DMR and SUBNOT. `CSF_TRANSPORT=tcp` selects the framed binding (4-byte length and JSON, port 9101), `CSF_BATCH=1` batches events. `STATE_FROM` lets a new instance read the journal of the old one (State primitive). Mcc: remote CSE registration, SP-relative and absolute paths, forwarding between CNFs. `csf-cse8.sh` prints the manifests (`MODE=mono|split|pool`).
- `deploy/fabric/tc-fabric2.sh`: fabric entries with `DMG_MODE=police|police-ack|shape` and `UL_SCALE`.
- `deploy/run-exp3.sh`, `deploy/p3-chain3.sh`, `deploy/p3-v3-driver.sh`, `deploy/p3-v3-driver-b8a.sh`, `deploy/s8a-lab.sh`, `deploy/lu-lab.sh`: runner and series of the second series.
- `deploy/calib/`: processor time per operation (warm-up, rotated repetitions); results in `results/testbed-vong3/calib/`.
- `deploy/interop/`: ACME as MN-CSE registered over Mcc; results in `results/testbed-vong3/interop/`.
- `sim/aggregate-vong3.js`, `sim/calibrate-vong3.js`, `sim/charts-vong3.js`: aggregation, model calibration on two load levels with extrapolation to 128 tenants, and Figs. 3 to 6. Their outputs are `results/aggregate-vong3.json` and `results/calibration-vong3.json`; figures are in `results/fig-v6/` and `results/fig-v5/`.

To recompute the tables: `tar -xzf data/testbed-vong3.tgz -C results`, then `node sim/aggregate-vong3.js results/testbed-vong3 > results/aggregate-vong3.json` and `node sim/calibrate-vong3.js results/testbed-vong3 results/aggregate-vong3.json`.

## Version 6.4

Version 6.4 answers the reviews of the first submission with new series of measurements. Each series has its own folder in `experiments/` with the run scripts, the CSE and manifests used in that series, the aggregation script (`tinh-*.py`), and `QUY-TAC.md`. That file holds the rules for including and excluding runs, written before the runs started (in Vietnamese). The raw data of each series is in `data/v64/`, one archive per series, with checksums in `data/v64/SHA256SUMS`. In the raw data, the account name on the lab servers is replaced by `user`.

| Series | Scripts | Data | Section of the paper (S: supplementary material) |
|---|---|---|---|
| Controlled repetition of S1, S2, S3, load levels and faults (A, B, C) | `experiments/abc/` | `abc-controlled-repetition.tgz` | V-E (Table VII), V-F (Table IX), V-J, S11 |
| Reruns of two runs of series A and B that overlapped a package update on the lab server | `experiments/abc-bu/` | `abc-bu-reruns.tgz` | none (series A and B are not reported in the paper) |
| S1 with 32 and 64 tenants | `experiments/r12/` | `r12-32-64-tenants.tgz` | V-J (Table XIII, Fig. 4) |
| ACME as the CSE behind the same network rules | `experiments/r13/`, `experiments/r13bu/` | `r13-acme-as-cse.tgz` | V-I, S10 |
| Bursty arrivals, radio jitter, WAN jitter and loss | `experiments/r21/` | `r21-jitter-loss-bursts.tgz` | V-K (Table XIV), S4 to S6 |
| Quota reallocation between DMR and SUBNOT | `experiments/r22/` | `r22-quota-controller.tgz` | V-G, S9 |
| Monolith with a hot standby | `experiments/r24/` | `r24-standby-monolith.tgz` | V-F (Table IX), S8 |
| Fault in each function under load | `experiments/r26/` | `r26-fault-per-function.tgz` | V-F (Table IX) |
| Fixed processor conditions (governor, idle states, warm-up) | `experiments/r27/` | `r27-controlled-conditions.tgz` | V-J, S11 |
| Base station and UEs on a second server | `experiments/r27a/` | `r27a-gnb-second-server.tgz` | V-J, S12 |
| Three security measurements | `experiments/r28/` | `r28-security.tgz` | IV-H |
| Two-phase migration (State primitive) | `experiments/sm2/` | `sm2-two-phase-migration.tgz` | V-H (Table XII), S2 |
| Several QoS flows and S1, S2 on the OpenAirInterface core | `experiments/oai-qfi/` | `oai-qfi-and-s2.tgz`, `oai-s2-fair-queue-off.tgz` | V-B, V-E, S1 |
| Runs excluded by the rules (no WAN delay, no route) | | `excluded-runs.tgz` | V-H |

Two runs of series A and B (A/S1-P-r3 and B/L8u-c-r1) overlapped a package update on the lab server. They were measured again on 4 December 2026 under the same rules; the reruns are in `abc-bu-reruns.tgz`, and the original runs stay unchanged in `results-abc` of `abc-controlled-repetition.tgz`. No number in the paper changes, because series A and B are not reported in it.

To recompute a series, extract its archive and run the aggregation script of the series on the extracted folder, for example `tar -xzf data/v64/r12-32-64-tenants.tgz` and `python3 experiments/r12/tinh-r12.py r12-32-64-tenants/testbed-r12/R results/calibration-vong3.json`. The first lines of each script give its arguments.

`experiments/oai-qfi/` holds our scripts and the PCC rules of the trial on the OpenAirInterface core. The Docker Compose files and the configuration of the core, the RAN simulator and the subscriber database are not included. They are adapted from the OpenAirInterface CN5G federation examples and from UERANSIM, and they stay under the licenses of those projects. `experiments/oai-qfi/GHI-CHEP.md` (in Vietnamese) gives the versions used and the changes.

## Version 8.0

Version 8.0 is the manuscript submitted to EAI Endorsed Transactions on Internet of Things. It cuts version 6.4 to the results of the two-by-two design (B0, B2, B3, P), the fault tests and the processor cost of the split, and drops the supplement. No new measurement was run for it. Every number in version 8.0 comes from the raw data and aggregates described in the sections "Journal version 6" and "Version 6.4".

