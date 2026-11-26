import unittest

from origin_policy import is_allowed_origin


class OriginPolicyTests(unittest.TestCase):
    def test_allows_configured_origin(self):
        self.assertTrue(is_allowed_origin("http://localhost:5173", {"http://localhost:5173"}))

    def test_rejects_unconfigured_origin_even_when_service_host_is_loopback(self):
        self.assertFalse(is_allowed_origin("https://attacker.example", {"http://localhost:5173"}))

    def test_allows_requests_without_browser_origin(self):
        self.assertTrue(is_allowed_origin(None, {"http://localhost:5173"}))


if __name__ == "__main__":
    unittest.main()
