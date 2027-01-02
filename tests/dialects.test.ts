import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type * as DialectsModule from "../app/lib/dialects";
// @ts-expect-error Node strip-types requires explicit .ts extension
import * as dialectsRuntime from "../app/lib/dialects.ts";

const { classifySound, groupSoundsByDialect, normalizeDialectName } =
  dialectsRuntime as typeof DialectsModule;

describe("normalizeDialectName", () => {
  it("normalizes common variant spellings and adjectives", () => {
    assert.equal(normalizeDialectName("standard"), "Standard");
    assert.equal(normalizeDialectName("Urmian"), "Urmia");
    assert.equal(normalizeDialectName("urmia"), "Urmia");
    assert.equal(normalizeDialectName("Barwar"), "Barwari");
    assert.equal(normalizeDialectName("Tyare"), "Tyari");
    assert.equal(normalizeDialectName("Baghdede"), "Bakhdede");
    assert.equal(normalizeDialectName("Bakhdida"), "Bakhdede");
    assert.equal(normalizeDialectName("Telkepe"), "Tel Kepe");
    assert.equal(normalizeDialectName("Nineveh Plains"), "Nineveh Plains");
  });

  it("preserves less common regional dialect names verbatim", () => {
    assert.equal(normalizeDialectName("Diyana-Zariwaw"), "Diyana-Zariwaw");
    assert.equal(normalizeDialectName("Chamba d-Mallik"), "Chamba d-Mallik");
    assert.equal(normalizeDialectName("Bohtan"), "Bohtan");
  });
});

describe("classifySound", () => {
  it("reads Standard from sounds.tags and regional dialects from sounds.note", () => {
    assert.deepEqual(
      classifySound({ tags: ["Standard"], ipa: "[kal.bɑː]" }),
      { dialects: ["Standard"], qualifiers: [] }
    );
    assert.deepEqual(
      classifySound({ note: "Urmia", ipa: "[t͡ʃæl.bɑː]" }),
      { dialects: ["Urmia"], qualifiers: [] }
    );
  });

  it("splits comma-separated regional notes and normalizes aliases", () => {
    assert.deepEqual(
      classifySound({ note: "Barwar, Nineveh Plains", ipa: "[x]" }),
      { dialects: ["Barwari", "Nineveh Plains"], qualifiers: [] }
    );
    assert.deepEqual(
      classifySound({ note: "Standard, Iraqi Koine", ipa: "[ˈmɪtˤ.rɑː]" }),
      { dialects: ["Standard", "Iraqi Koine"], qualifiers: [] }
    );
  });

  it("separates grammatical, register, and contextual qualifiers from dialect names", () => {
    assert.deepEqual(
      classifySound({ tags: ["Standard", "singular"], ipa: "[pəniːθɑː]" }),
      { dialects: ["Standard"], qualifiers: ["singular"] }
    );
    assert.deepEqual(
      classifySound({ tags: ["plural"], ipa: "[pɪn.jɑːθɑː]" }),
      { dialects: ["General"], qualifiers: ["plural"] }
    );
    assert.deepEqual(
      classifySound({ note: "Urmia, colloquial", ipa: "[x]" }),
      { dialects: ["Urmia"], qualifiers: ["colloquial"] }
    );
    assert.deepEqual(
      classifySound({
        tags: ["Standard"],
        note: "preceding two consonants",
        ipa: "[bɪ-]",
      }),
      { dialects: ["Standard"], qualifiers: ["preceding two consonants"] }
    );
    assert.deepEqual(
      classifySound({ note: "sound", ipa: "[l]" }),
      { dialects: ["General"], qualifiers: ["sound"] }
    );
  });

  it("keeps semicolon sub-regions and context notes as qualifiers under the primary dialect", () => {
    assert.deepEqual(
      classifySound({ note: "Nineveh Plains; Tesqopa", ipa: "[ʔiːley]" }),
      { dialects: ["Nineveh Plains"], qualifiers: ["Tesqopa"] }
    );
    assert.deepEqual(
      classifySound({ note: "Tyari; Upper Tyari", ipa: "[kʃɑːʃɑː]" }),
      { dialects: ["Tyari"], qualifiers: ["Upper Tyari"] }
    );
    assert.deepEqual(
      classifySound({
        note: "Nineveh Plains; fossilized in certain phrases",
        ipa: "[mu]",
      }),
      {
        dialects: ["Nineveh Plains"],
        qualifiers: ["fossilized in certain phrases"],
      }
    );
  });
});

describe("groupSoundsByDialect", () => {
  it("groups ܟܲܠܒܵܐ in canonical dialect order", () => {
    const grouped = groupSoundsByDialect([
      { tags: ["Standard"], ipa: "[kal.bɑː]" },
      { note: "Nineveh Plains", ipa: "[kal.bɑː]" },
      { note: "Tyari", ipa: "[kæl.bɑː]" },
      { note: "Urmia", ipa: "[t͡ʃæl.bɑː]" },
      { note: "Urmia", ipa: "[t͡ʃæl.vɑː]" },
    ]);

    assert.equal(grouped.isCompact, false);
    assert.equal(grouped.isStandardOnly, false);
    assert.equal(grouped.hasMultipleDialects, true);
    assert.equal(grouped.namedDialectCount, 4);
    assert.equal(grouped.totalEntries, 5);
    assert.deepEqual(
      grouped.groups.map((g) => ({
        dialect: g.dialect,
        ipas: g.items.map((i) => i.ipa),
      })),
      [
        { dialect: "Standard", ipas: ["[kal.bɑː]"] },
        { dialect: "Urmia", ipas: ["[t͡ʃæl.bɑː]", "[t͡ʃæl.vɑː]"] },
        { dialect: "Nineveh Plains", ipas: ["[kal.bɑː]"] },
        { dialect: "Tyari", ipas: ["[kæl.bɑː]"] },
      ]
    );
  });

  it("groups ܐܸܡܵܐ with multiple IPAs under Nineveh Plains", () => {
    const grouped = groupSoundsByDialect([
      { tags: ["Standard"], ipa: "[ˈʔɪm.mɑː]" },
      { note: "Nineveh Plains", ipa: "[ʔɪmma]" },
      { note: "Nineveh Plains", ipa: "[jɪmma]" },
      { note: "Urmia", ipa: "[jɪmma]" },
    ]);

    assert.equal(grouped.hasMultipleDialects, true);
    assert.equal(grouped.namedDialectCount, 3);
    assert.deepEqual(
      grouped.groups.map((g) => ({
        dialect: g.dialect,
        ipas: g.items.map((i) => i.ipa),
      })),
      [
        { dialect: "Standard", ipas: ["[ˈʔɪm.mɑː]"] },
        { dialect: "Urmia", ipas: ["[jɪmma]"] },
        { dialect: "Nineveh Plains", ipas: ["[ʔɪmma]", "[jɪmma]"] },
      ]
    );
  });

  it("groups ܩܵܕ݂ܹܡ across Standard, Urmia, and Nineveh Plains", () => {
    const grouped = groupSoundsByDialect([
      { tags: ["Standard"], ipa: "[qɑːðeːm]" },
      { note: "Nineveh Plains", ipa: "[qɑːðɪmː]" },
      { note: "Urmia", ipa: "[qɑːdɪmː]" },
    ]);

    assert.equal(grouped.hasMultipleDialects, true);
    assert.equal(grouped.namedDialectCount, 3);
    assert.deepEqual(
      grouped.groups.map((g) => ({
        dialect: g.dialect,
        ipas: g.items.map((i) => i.ipa),
      })),
      [
        { dialect: "Standard", ipas: ["[qɑːðeːm]"] },
        { dialect: "Urmia", ipas: ["[qɑːdɪmː]"] },
        { dialect: "Nineveh Plains", ipas: ["[qɑːðɪmː]"] },
      ]
    );
  });

  it("returns compact mode for Standard-only entries", () => {
    const grouped = groupSoundsByDialect([
      { tags: ["Standard"], ipa: "[ʃlɑːmɑː]" },
    ]);

    assert.equal(grouped.isCompact, true);
    assert.equal(grouped.isStandardOnly, true);
    assert.equal(grouped.hasMultipleDialects, false);
    assert.equal(grouped.namedDialectCount, 1);
    assert.equal(grouped.groups.length, 1);
    assert.equal(grouped.groups[0].dialect, "Standard");
  });

  it("returns empty groups when sounds are absent or have no IPA", () => {
    assert.deepEqual(groupSoundsByDialect(undefined).groups, []);
    assert.deepEqual(groupSoundsByDialect([]).groups, []);
    assert.deepEqual(
      groupSoundsByDialect([{ tags: ["Standard"], ipa: "   " }]).groups,
      []
    );
  });

  it("splits combined notes, normalizes Urmian, and orders other dialects before General", () => {
    const grouped = groupSoundsByDialect([
      { tags: ["plural"], ipa: "[gen.pl]" },
      { note: "Urmian", ipa: "[ur.1]" },
      { note: "Barwar, Nineveh Plains", ipa: "[shared]" },
      { note: "Bohtan", ipa: "[boh]" },
      { note: "Bakhdede", ipa: "[bakh]" },
    ]);

    assert.deepEqual(
      grouped.groups.map((g) => g.dialect),
      ["Urmia", "Nineveh Plains", "Barwari", "Bakhdede", "Bohtan", "General"]
    );
    assert.equal(grouped.namedDialectCount, 5);
    assert.equal(grouped.groups[5].items[0].qualifierLabel, "plural");
  });

  it("deduplicates exact (dialect, qualifier, ipa) entries", () => {
    const grouped = groupSoundsByDialect([
      { note: "Urmia", ipa: "[jɪmma]" },
      { note: "Nineveh Plains, Urmia", ipa: "[jɪmma]" },
      { note: "Urmia", ipa: " [jɪmma] " },
      { note: "sound", ipa: "[l]" },
      { note: "sound", ipa: "[l]" },
      { note: "Nineveh Plains", tags: ["masculine"], ipa: "[waːweː]" },
      { note: "Nineveh Plains", tags: ["feminine"], ipa: "[waːwa]" },
    ]);

    assert.equal(grouped.totalEntries, 5);
    const urmia = grouped.groups.find((g) => g.dialect === "Urmia");
    assert.deepEqual(
      urmia?.items.map((i) => i.ipa),
      ["[jɪmma]"]
    );
    const general = grouped.groups.find((g) => g.dialect === "General");
    assert.equal(general?.items.length, 1);
    assert.equal(general?.items[0].qualifierLabel, "sound");

    const nineveh = grouped.groups.find((g) => g.dialect === "Nineveh Plains");
    assert.deepEqual(
      nineveh?.items.map((i) => ({
        ipa: i.ipa,
        qualifier: i.qualifierLabel,
      })),
      [
        { ipa: "[jɪmma]", qualifier: "" },
        { ipa: "[waːweː]", qualifier: "masculine" },
        { ipa: "[waːwa]", qualifier: "feminine" },
      ]
    );
  });

  it("groups untagged entries under General", () => {
    const grouped = groupSoundsByDialect([{ ipa: "[ˈʔa.bɑː]" }]);

    assert.equal(grouped.isCompact, true);
    assert.equal(grouped.isStandardOnly, false);
    assert.equal(grouped.namedDialectCount, 0);
    assert.equal(grouped.groups[0].dialect, "General");
    assert.equal(grouped.groups[0].items[0].ipa, "[ˈʔa.bɑː]");
  });
});
