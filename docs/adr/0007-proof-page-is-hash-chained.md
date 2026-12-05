# The proof page is hash-chained

Each line on the proof page carries a hash of the line before it, so changing any earlier line breaks every hash after it. The proof page and the scoreboard read from this log. The log lives outside the AI buyer, so the AI buyer can ask to pay but cannot approve itself or edit its own record.

This is the tamper-evident part of the proof page. It is cut before the guard rules are: the fallback is the plain log, in which every line keeps the fields in the glossary. The hash chain adds no new decision, so cutting it changes no guard rule.
