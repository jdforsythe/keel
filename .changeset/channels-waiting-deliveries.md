---
"@keel/std-channels": patch
---

A stream queues and reads only what it follows (std.channels-limits Waiting deliveries): a `committed` report's key of a store outside the stream's `stores` is neither queued nor read, one read waits per store, and a save reported again with the head queued last adds nothing. The bound of 256 counts the deliveries the stream has not taken, so one report naming many keys ends no stream.
