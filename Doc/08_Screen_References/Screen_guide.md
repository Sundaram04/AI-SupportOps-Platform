# Review the ticket screens

The wireframes use fictional records to show how the queue, handoff and release decision should look. They are design references, with no live controls.

![Ticket queue](../08_Screen_References/01_Queue.svg)

![After three attempts](../08_Screen_References/02_Handoff.svg)

![Production review](../08_Screen_References/03_Production_review.svg)

## Screen review

| Screen | What to check |
| --- | --- |
| Queue | Locate an urgent ticket, filter by owner and identify a case at the three-attempt limit. Check that severity and environment remain distinct. |
| Handoff | Verify that the user can see the recipient, reason, symptoms, results, deadline and next action. No fourth solution is offered. |
| Production review | Verify the change identity, selected environment, DEV tests, human validation and rollback before approval. Hide controls for users without release authority. |

## Review scenarios

- A requester returning from a failed workaround must see the existing evidence and attempt number.
- An engineer opening the third failed attempt must see which approved runs actually executed.
- A release approver opening an old link must see a stale decision message if the candidate changed.
- A keyboard user must be able to copy the brief, cancel a review and return to the same queue row.

[Documentation home](../README.md) / [Read offline](../12_Interactive_Reference/index.html#Screen_guide)
