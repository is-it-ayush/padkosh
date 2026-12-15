/** What changed in the data, newest first. Add a line when the seed changes in a way people would notice. */
export const CHANGES: { date: string; items: string[] }[] = [
  {
    date: "2026-12-14",
    items: [
      "The same old type puts र् above a letter in a way the scan read as ं after it. About 320 words are read right now, where other entries show the word (“परिवतंन” is now परिवर्तन, “स्पशं” is now स्पर्श).",
      "Some older volumes print अ in an old style that the scan read as श्र. About 210 words are read right now, where other entries show the word is in use (“श्रर्थव्यवस्था” is now अर्थव्यवस्था, “श्रौद्योगिक” is now औद्योगिक). Real श्र words like श्रम and श्रेणी are untouched.",
      "Took scan specks like stray quotes, “_” and “!” off the edges of Hindi words in about 980 readings (“_अपाकुंचन” is now अपाकुंचन). A speck inside a word is left as read and marked “May be misread”.",
      "Took misread subject codes off the end of about 280 science headwords (“absolute coulomb Pig” is now “absolute coulomb”, under Physics), and put back last words whose first letter the scan misread (“contact Jens” is now “contact lens”).",
      "Split about 1,000 entries that had run into the one above, where a skewed scan set the headword out past the margin (“capitalistic economy enterprise” is now two terms). Hindi lines whose English the scan lost no longer get added to the term above, and the scan watermark is gone from the headwords.",
      "Mended about 1,500 Hindi words the scan broke into spellings no print could hold, using the spelling other entries use (“अ्रवण” is now श्रवण, “सिद॒धांत” is now सिद्धांत). Where no other entry shows the right one, the word is left as read and marked “May be misread”.",
      "Read about 6,600 Hindi lines in Sciences Vol. 2 again from the scan. Many terms had lost their first word (“positive lens” showed only लेन्स, now धनात्मक लेन्स), and about 1,200 terms are back.",
      "Removed about 115 entries that came from the front pages of three glossaries, not the glossary itself: the expert committee lists (names and cities like “CHANDRA” and “Ahmedabad”) and the examples in the prefaces.",
      "Terms from Sciences Vol. 2 now show their printed page number.",
      "Took scan specks like “G!” and “Pi)” out of about 870 Hindi terms (“G! हिमभित्ति” is now हिमभित्ति). The Hindi words are unchanged.",
      "Read 0 back as o in English headwords (“g0ssypinus”) and took out subject codes the scan garbled into digits (“cosmic ray P19 telescope”). About 900 terms this kept out are back.",
      "Took more misread subject codes out of English headwords (“partial differential Adth equation” is now “partial differential equation”). Lines that held only a code and no headword are gone.",
      "Removed stray quote marks the scan left in about 230 English headwords (“Canis lupus’”, “choking coil Phy’”), so their subject is now read right too.",
      "Fixed about 300 English headwords the scan misread letter for letter (“complex” read as “cornplex”, “effect” as “cffect”).",
      "Put back the first word of 9 headwords the parser dropped (“letter of credit” had become “of credit”).",
      "Search now treats चन्द्र and चंद्र, and British and American spellings (colour, color), as the same.",
      "Check my text now spots phrases like ऑपरेटिंग सिस्टम, not only single words.",
      "Links to a term whose headword was corrected now lead to the corrected one.",
      "Added Sciences Vol. 2, read from the scan, and the sciences, humanities and designations glossaries.",
      "Joined words the print split across two lines.",
      "Each term links to its page in the scanned glossary.",
    ],
  },
  {
    date: "2026-12-13",
    items: ["First data: CSTT glossaries from the Internet Archive, rebuilt from the scans."],
  },
];
