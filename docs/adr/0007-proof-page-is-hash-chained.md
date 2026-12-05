# The proof page is hash-chained

Each line on the proof page carries a hash of the line before it, so changing any earlier line breaks every hash after it. The proof page and the scoreboard read from this log. The log lives outside the AI buyer, so the AI buyer can ask to pay but cannot approve itself or edit its own record.

This is the tamper-evident part of the proof page. It is cut before the guard rules are: the fallback is the plain log, in which every line keeps the fields in the glossary. The hash chain adds no new decision, so cutting it changes no guard rule.

The page shows chain intact while every stored line still agrees with the hashes on the log, and chain broken when any stored line has been changed, including the last. Each line stores the hash of the line before it and a hash of its own fields, so a change to an earlier line also breaks every line after it. The chain is not a signature: rewriting every hash would hide an edit. A line for money that moved also stores the transaction id. That id is evidence the bank sent the payment. It does not explain pay, hold, or block. The product log is the Next.js guard (0009). The Python prototype keeps the plain log.
