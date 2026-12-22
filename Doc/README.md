# AI SupportOps Platform

Design proposal, 22 December 2026. The platform should help users resolve issues in public cloud, private cloud, DevOps, application development and production. A ticket has one shared limit of three actionable AI solutions. A failed third attempt leads to a human handoff. Verified outcomes can improve later recommendations.

## Start here

1. Open the [offline guide](12_Interactive_Reference/index.html) for the complete design, five flowcharts, architecture map and three screen references. Keep the folders together. Use Ctrl+F to search.
2. Open the [eight-page workflow playbook](09_Workflows/Resolution_playbook.pdf). Page 7 gives a worked example. Page 8 is a fillable form. Save a copy before entering real details.
3. Use the [service directory and acceptance workbook](04_Organisation_Settings/Routing_and_acceptance.xlsx). Enter your verified contacts on Service directory. The Example routes tab is illustrative. The Acceptance tests tab has 28 planned cases, all marked Not run.
4. Review [the open decisions](13_Research_Handoff/Pilot_and_decisions.md) before connecting any real service. Confirm the contact directory, escalation clock, approved data boundary, deployment safeguards and knowledge owner.
5. For a text message to copy, use the [initial findings template](09_Workflows/Handoff_template.md) or the [filled example](09_Workflows/Handoff_example.md).

## Reading map

| Folder | Topic | Chapter |
| --- | --- | --- |
| 01 | Executive Summary | [What the platform should do](01_Executive_Summary/Product_brief.md) |
| 02 | Architecture | [Architecture and trust boundaries](02_Architecture/System_design.md) |
| 02 | Architecture | [Data model and event contracts](02_Architecture/Data_and_events.md) |
| 03 | Navigation | [Workspace navigation](03_Navigation/Navigation.md) |
| 04 | Organisation Settings | [Who should take the next action?](04_Organisation_Settings/Ownership_and_routing.md) |
| 05 | Project Settings | [How to onboard a service](05_Project_Settings/Connect_a_service.md) |
| 06 | Modules | [How the agents work together](06_Modules/Agent_responsibilities.md) |
| 06 | Modules | [How each resolved case improves the next one](06_Modules/Continuous_learning.md) |
| 06 | Modules | [How to measure improvement](06_Modules/Outcome_metrics.md) |
| 07 | UI UX | [What the user sees](07_UI_UX/Interaction_spec.md) |
| 08 | Screen References | [Review the ticket screens](08_Screen_References/Screen_guide.md) |
| 09 | Workflows | [What counts as one of the three attempts?](09_Workflows/Attempt_policy.md) |
| 09 | Workflows | [How an approved fix reaches production](09_Workflows/Release_controls.md) |
| 09 | Workflows | [A completed handoff after three attempts](09_Workflows/Handoff_example.md) |
| 09 | Workflows | [Copyable initial findings template](09_Workflows/Handoff_template.md) |
| 10 | Permissions | [Who may see, propose, approve or act?](10_Permissions/Access_model.md) |
| 11 | Source and Evidence | [What informed the design](11_Source_and_Evidence/Reference_register.md) |
| 13 | Research Handoff | [What to decide before the pilot](13_Research_Handoff/Pilot_and_decisions.md) |
| 13 | Research Handoff | [Acceptance scenarios for the pilot](13_Research_Handoff/Acceptance_cases.md) |

## Reusable reference data

The 13_Research_Handoff folder contains the document index, proposed policy, example routing rules and planned acceptance cases in JSON. These files describe the design. No live integration, automated message, software installation, test run or deployment is part of this package.
