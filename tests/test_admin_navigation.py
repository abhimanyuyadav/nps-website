import unittest
from pathlib import Path

from api.admin_navigation import ALIASES, EDITORS, EDITOR_PATHS, classify


class AdminNavigationTests(unittest.TestCase):
    def test_specific_editor_names_and_aliases_open_one_editor(self):
        shared = {"hero image", "admissions", "admission", "भर्ना"}
        for row in EDITORS:
            for name in [row["label"], *row["aliases"]]:
                with self.subTest(name=name):
                    keys = classify("edit " + name)["keys"]
                    if name in shared:
                        self.assertIn(row["key"], keys)
                    else:
                        self.assertEqual(keys, [row["key"]])

    def test_every_admin_page_has_english_and_nepali_commands(self):
        root = Path(__file__).resolve().parents[1] / "app/admin"
        paths = {p.parent.relative_to(root).as_posix() for p in root.rglob("page.tsx")}
        self.assertIn("admissions/[id]", paths)
        paths.remove("admissions/[id]")
        paths.remove(".")
        self.assertEqual(paths | {"dashboard"} | set(EDITOR_PATHS.values()), set(ALIASES))
        for key, aliases in ALIASES.items():
            names = aliases.split("|")
            for name in [names[0], next(n for n in names if not n.isascii())]:
                with self.subTest(key=key, name=name):
                    self.assertIn(key, classify("open " + name)["keys"])

    def test_spoken_commands_and_menu_names(self):
        cases = {
            "Open the teachers?": ["teachers"],
            "open department?": ["departments"],
            "ग्यालरी खोल्नुहोस्?": ["gallery"],
            "होमपेजको मुख्य फोटो खोल्नुहोस्।": ["home-cards-hero"],
            "गृहपृष्ठको फोटो खोल्नुहोस्।": ["home-cards-hero"],
            "विभागको पृष्ठभूमि फोटो खोल्नुहोस्।": ["department-photo"],
            "पृष्ठको पृष्ठभूमि फोटो खोल्नुहोस्।": ["page-background-photos"],
            "विद्यालय जीवनको तस्बिर खोल्नुहोस्।": ["campus-life-photo"],
            "open the tools menu": ["media", "ai", "jobs"],
            "उपकरणहरू खोल्नुहोस्।": ["media", "ai", "jobs"],
            "open AI and automation": ["ai", "jobs"],
            "फारुम खोनुहोस्": ["forms"],
            "open school email": ["settings-contact"],
            "/admin/users?": [],
            "https://example.org/teachers?": [],
        }
        for command, expected in cases.items():
            with self.subTest(command=command):
                self.assertEqual(classify(command)["keys"], expected)

    def test_intents(self):
        for command, result in [
            ("open department, I want to change something", ["departments"]),
            ("विभागको फोटो बदल्नुहोस्", ["department-photo"]),
            ("शिक्षकको फोन नम्बर", ["teachers"]),
            ("open campus life", ["campus-life"]),
            ("open school life", ["campus-life"]),
            ("edit school history", ["history"]),
            ("edit homepage hero image", ["home-cards-hero"]),
            ("open the editor", ["website"]),
            ("open event registrations", ["registrations"]),
            ("change admissions", ["admissions", "admissions-page"]),
            ("open admission applications", ["admissions"]),
            ("https://example.org/admin/articles", []),
            ("/admin/workflow-token", []),
        ]:
            self.assertEqual(classify(command)["keys"], result)
        self.assertTrue(classify("open all")["directory"])
        for path, key in EDITOR_PATHS.items():
            self.assertEqual(classify(path)["keys"], [key])
        self.assertTrue(classify("सबै पृष्ठहरू देखाउनुहोस्")["directory"])
        identifier = "abc123" * 5
        intent = classify("/admin/admissions/" + identifier + "?archive=1")
        self.assertEqual(intent["applicationId"], identifier)
        self.assertTrue(intent["archive"])
