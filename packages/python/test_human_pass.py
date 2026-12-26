import subprocess
import time
import unittest
import urllib.request
from pathlib import Path

from human_pass import HumanPass, HumanPassError

CLI = Path(__file__).parent.parent / "js/bin/cli.js"
URL = "http://127.0.0.1:8793"


class SandboxTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = subprocess.Popen(["node", str(CLI), "sandbox", "--port", "8793"], stdout=subprocess.DEVNULL)
        for _ in range(100):
            try:
                urllib.request.urlopen(URL + "/v1/status").close()
                return
            except OSError:
                time.sleep(0.05)
        raise RuntimeError("sandbox didn't start")

    @classmethod
    def tearDownClass(cls):
        cls.server.terminate()
        cls.server.wait()

    def test_answers(self):
        p = HumanPass(URL)
        r = p.ask("ada", place="shop.example", min_score=70, visitor=True)
        self.assertTrue(r and r.answers["min_score"] and r.receipt and r.visitor)
        self.assertFalse(p.ask("bo"))
        self.assertEqual(p.ask("ada", min_score=90).refused, "score_probing")

    def test_errors_have_a_code_and_a_fix(self):
        with self.assertRaises(HumanPassError) as e:
            HumanPass(URL).ask("ada", min_score=71)
        self.assertEqual(e.exception.code, "bad_input")
        self.assertTrue(e.exception.fix)


if __name__ == "__main__":
    unittest.main()
