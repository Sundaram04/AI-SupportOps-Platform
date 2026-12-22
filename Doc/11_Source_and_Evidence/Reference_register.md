# What informed the design

Only the original Verto V3 repository, the specified Support Ops Agent project and the local Azure DevOps research were used as project references.

## Project evidence

| Reference | Observed scope | Design use |
| --- | --- | --- |
| [Verto support workflows](https://github.com/aeravt-verto/verto-platform-v3/blob/DEV/Verto-V3-Documentation/09_Workflows/02_Workflow_Definitions.md) | Workflow 94 describes assignment, priority, resolve-by date and progress. | Ticket ownership and deadlines |
| [Verto journeys](https://github.com/aeravt-verto/verto-platform-v3/blob/DEV/Verto-V3-Documentation/09_Workflows/01_End_to_End_Journeys.md) | Independent review and explicit publication appear in other workflows. | Separate reviewers and version checks |
| [Verto release plan](https://github.com/aeravt-verto/verto-platform-v3/blob/DEV/Verto-V3-Documentation/12_Operations/03_Deployment_and_Release_Plan.md) | Documents a local DEV baseline and a proposed deployment plan. | Treat live CI/CD as future integration work. |
| [Current ticket service](https://github.com/Sundaram04/support-ops-agent/blob/main/src/main/java/com/aeravt/supportops/service/TicketService.java) | The service classifies ticket text and saves the result. | Keep classification and persistence as baseline capabilities. |
| [Current build file](https://github.com/Sundaram04/support-ops-agent/blob/main/pom.xml) | Java 21, Spring Boot, Spring AI, Google GenAI, JPA and PostgreSQL dependencies. | Preserve the chosen backend technology in the proposed independent project. |

## Local UI research

The Azure-DevOps-Research package supplies a 13-part reference layout. Its README distinguishes direct observation from partial and unverified views. The handoff files UI_MEASUREMENTS.json, COMPONENT_LIBRARY.json and COMPLETE_SCREEN_INVENTORY.json informed navigation, the ticket grid, typography and details tabs. The new wireframes are original proposals. The research did not verify live environment approvals.

## Requirements and limits

The continuous-learning goal, three-attempt ceiling, user-directed escalation and human approvals came from the project brief. Example names, incidents and times are fictional. The data policy, evidence model, early escalation rules, operational controls and acceptance scenarios are proposed design decisions. No private code, runtime credentials, production records or real contacts are bundled.

Architecture, onboarding, permissions and release chapters include the relevant provider documentation. The GitHub links may require access. The offline guide and diagrams work without those links.

[Documentation home](../README.md) / [Read offline](../12_Interactive_Reference/index.html#Reference_register)
