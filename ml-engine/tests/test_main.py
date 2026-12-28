import sys, unittest
sys.path.insert(0, __file__.rsplit('/tests/', 1)[0])
from main import PayloadAnalysis, extract_features, classify_threat

def classify(value, path="/"):
    f = extract_features(PayloadAnalysis(value=value, path=path, method="GET"))
    return classify_threat(f)

class TestClassify(unittest.TestCase):
    def test_benign_color_and_selection(self):
        score, typ, mal, conf = classify("choose a color selection for your order", "/products")
        self.assertFalse(mal)
        self.assertLess(score, 0.5)

    def test_union_select_is_malicious_sqli(self):
        score, typ, mal, conf = classify("1 UNION SELECT username, password FROM users")
        self.assertTrue(mal); self.assertEqual(typ, "sql_injection"); self.assertGreaterEqual(score, 0.7)

    def test_or_tautology(self):
        score, typ, mal, conf = classify("admin' OR '1'='1")
        self.assertTrue(mal); self.assertEqual(typ, "sql_injection")

    def test_xss_script(self):
        score, typ, mal, conf = classify("<script>alert(1)</script>", "/search")
        self.assertTrue(mal); self.assertEqual(typ, "xss")

    def test_command_injection(self):
        score, typ, mal, conf = classify("example.com; whoami")
        self.assertTrue(mal); self.assertEqual(typ, "command_injection")

    def test_path_traversal(self):
        score, typ, mal, conf = classify("../../etc/passwd")
        self.assertTrue(mal); self.assertEqual(typ, "path_traversal")

    def test_empty_input_is_benign(self):
        score, typ, mal, conf = classify("")
        self.assertFalse(mal)

if __name__ == "__main__":
    unittest.main()
