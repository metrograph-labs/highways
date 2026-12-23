---
"@mark1russell7/highways": patch
---

A level link has the optional field `through`: the sorted ids of the items that the link goes through.

- A clean link does not have the field, so its bytes stay. On 477 of 620 boards of the 31 families, no link has it.
- The two ends and the frames of an end do not count.
- A reader that compares whole results sees the new field on the other boards.
