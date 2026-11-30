/**
 * @feature
 * Regression tests for issue #349 — the SC001 code-identifier exemption ignored
 * acronym configuration and capped acronyms at four characters.
 *
 * An uppercase-leading underscore token such as `HTTP_Client` is exempt from
 * sentence casing when one of its segments is an acronym the term table spells
 * in uppercase. That check read the built-in `casingTerms` table directly, so an
 * acronym a project added through `acronyms` or `properNouns` never counted, and
 * it required `isAcronym`, whose four-character cap rejected `HTTPS` even though
 * the built-in table spells it in uppercase.
 */
import { describe, test, expect } from "@jest/globals";
import { lint } from "markdownlint/promise";
import sentenceCaseRule from "../../src/rules/sentence-case-heading.js";

/**
 * Lint one Markdown line with SC001 and return its violations.
 * @param {string} markdown - The Markdown line to lint.
 * @param {object|boolean} [ruleConfig=true] - SC001 configuration.
 * @returns {Promise<Array<object>>} Violations reported for the line.
 */
async function violations(markdown, ruleConfig = true) {
  const results = await lint({
    strings: { "test.md": `${markdown}\n` },
    customRules: [sentenceCaseRule],
    config: { default: false, "sentence-case-heading": ruleConfig },
    resultVersion: 3,
  });
  return results["test.md"] || [];
}

const CONFIGURED_TERMS = ["IO", "DOM"];

describe("SC001 identifier exemption honors configured acronyms (#349)", () => {
  describe.each([
    ["acronyms", { acronyms: CONFIGURED_TERMS }],
    ["properNouns", { properNouns: CONFIGURED_TERMS }],
  ])("configured through %s", (_key, ruleConfig) => {
    test("test_should_not_flag_IO_Error_when_IO_is_configured", async () => {
      expect(await violations("## An IO_Error occurred", ruleConfig)).toHaveLength(0);
    });

    test("test_should_not_flag_React_DOM_when_DOM_is_configured", async () => {
      expect(await violations("## Using React_DOM directly", ruleConfig)).toHaveLength(0);
    });

    test("test_should_not_flag_IO_Error_as_first_word_when_IO_is_configured", async () => {
      expect(await violations("## IO_Error handling", ruleConfig)).toHaveLength(0);
    });

    test("test_should_not_flag_IO_Error_in_bold_text_when_IO_is_configured", async () => {
      expect(await violations("- **An IO_Error occurred**", ruleConfig)).toHaveLength(0);
    });

    test("test_should_still_flag_ABC_Def_when_ABC_is_not_configured", async () => {
      expect(await violations("## Raising ABC_Def errors", ruleConfig)).toHaveLength(1);
    });
  });

  test("test_should_not_flag_IO_Error_when_IO_is_configured_through_deprecated_specialTerms", async () => {
    const warn = console.warn;
    console.warn = () => {};
    try {
      expect(
        await violations("## An IO_Error occurred", { specialTerms: CONFIGURED_TERMS }),
      ).toHaveLength(0);
    } finally {
      console.warn = warn;
    }
  });

  test("test_should_flag_IO_Error_when_IO_is_not_configured", async () => {
    expect(await violations("## An IO_Error occurred")).toHaveLength(1);
  });

  test("test_should_flag_React_DOM_when_DOM_is_not_configured", async () => {
    expect(await violations("## Using React_DOM directly")).toHaveLength(1);
  });
});

describe("SC001 identifier exemption accepts built-in acronyms of any length (#349)", () => {
  test("test_should_not_flag_HTTPS_Client_when_HTTPS_is_a_built_in_uppercase_term", async () => {
    expect(await violations("## Tuning the HTTPS_Client pool")).toHaveLength(0);
  });

  test("test_should_not_flag_HTTP_Client_when_HTTP_is_a_built_in_uppercase_term", async () => {
    expect(await violations("## Tuning the HTTP_Client pool")).toHaveLength(0);
  });

  test("test_should_not_flag_HTTPS_Client_in_bold_text", async () => {
    expect(await violations("- **Tuning the HTTPS_Client pool**")).toHaveLength(0);
  });

  test("test_should_flag_HELLO_World_when_HELLO_is_not_a_term", async () => {
    expect(await violations("## Printing HELLO_World output")).toHaveLength(1);
  });

  test("test_should_not_flag_a_five_letter_configured_acronym_segment", async () => {
    expect(
      await violations("## Handling KAFKA_Consumer lag", { acronyms: ["KAFKA"] }),
    ).toHaveLength(0);
  });
});
