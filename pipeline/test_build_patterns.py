import json, os, sys, unittest
sys.path.insert(0, os.path.dirname(__file__))
from build_patterns import build, count_skills, llm_extract

HERE = os.path.dirname(__file__)

class TestPipeline(unittest.TestCase):
    def test_counts_each_experience_once(self):
        c = count_skills(["pointer pointer malloc", "no match here"])
        self.assertEqual(c["C & Pointers"], 1)

    def test_word_boundaries(self):
        self.assertEqual(count_skills(["adpointerx"])["C & Pointers"], 0)

    def test_build_sample(self):
        with open(os.path.join(HERE, "experiences.sample.json"), encoding="utf-8") as f:
            out = {c["slug"]: c for c in build(json.load(f))}
        self.assertEqual(set(out), {"tcs", "zoho"})
        self.assertEqual(out["zoho"]["experiences_analyzed"], 2)
        zoho = {s["name"]: s["weight"] for s in out["zoho"]["skills"]}
        self.assertEqual(max(zoho, key=zoho.get), "C & Pointers")
        tcs = {s["name"] for s in out["tcs"]["skills"]}
        self.assertTrue({"Aptitude", "OOP", "DBMS & SQL"} <= tcs)

class TestLLM(unittest.TestCase):
    def setUp(self):
        os.environ["GROQ_API_KEY"] = "test"

    def tearDown(self):
        os.environ.pop("GROQ_API_KEY", None)

    def fake(self, content):
        return lambda body: {"choices": [{"message": {"content": content if isinstance(content, str) else json.dumps(content)}}]}

    def test_llm_adds_missed_skill_and_question_types(self):
        exps = [{"company": "Acme", "text": "They asked me to reverse a linked list."}]
        post = self.fake({"skills": ["DSA", "Operating Systems", "Made Up"], "question_types": ["Linked list reversal", "  "]})
        out = build(exps, use_llm=True, post=post)[0]
        names = {s["name"] for s in out["skills"]}
        self.assertEqual(names, {"DSA", "Operating Systems"})  # unknown skill dropped
        self.assertEqual(out["question_types"], ["linked list reversal"])

    def test_llm_garbage_falls_back_to_keywords(self):
        import io, contextlib
        exps = [{"company": "Acme", "text": "pointer and malloc questions"}]
        with contextlib.redirect_stderr(io.StringIO()):
            out = build(exps, use_llm=True, post=self.fake("not json"))[0]
        self.assertEqual([s["name"] for s in out["skills"]], ["C & Pointers"])
        self.assertNotIn("question_types", out)

    def test_no_key_means_no_llm(self):
        os.environ.pop("GROQ_API_KEY")
        self.assertIsNone(llm_extract("x", post=lambda b: 1 / 0))

if __name__ == "__main__":
    unittest.main()
