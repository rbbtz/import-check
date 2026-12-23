"""Writes an invented equipment list with the mistakes real spreadsheets tend to have.

Usage: python3 scripts/make_sample.py
It always writes the same file, and data/planted.json records every mistake it put in.
"""
import csv
import datetime as dt
import io
import json
import pathlib
import random

ROOT = pathlib.Path(__file__).resolve().parent.parent
R = random.Random(11238)
ITEMS = [("Infusion pump", "Infusion", 2350), ("Patient monitor", "Monitoring", 4180), ("Pulse oximeter", "Monitoring", 385),
         ("Exam table", "Furniture", 1490), ("Vital signs cart", "Monitoring", 960), ("Portable ultrasound", "Imaging", 18600),
         ("ECG machine", "Monitoring", 3275), ("Wheelchair", "Mobility", 240), ("Patient lift", "Mobility", 2890),
         ("Digital thermometer", "Monitoring", 48), ("Syringe pump", "Infusion", 1725), ("Exam light", "Furniture", 415)]
SITES = ["Main clinic, Room 1", "Main clinic, Room 2", "Main clinic, Room 4", "East clinic, Room 1", "East clinic, Storage", "Mobile unit"]
PEOPLE = ["dana.ortiz", "lee.park", "sam.wright", "priya.nair"]
START = dt.date(2021, 2, 1)


def make():
    rows, planted = [], {}
    note = lambda kind, i: planted.setdefault(kind, []).append(i)
    for i in range(240):
        name, kind, cost = R.choice(ITEMS)
        day = START + dt.timedelta(days=R.randrange(1900))
        price = round(cost * R.uniform(0.9, 1.12), 2)
        rows.append({
            "Asset #": f"{R.randrange(100, 999)}{i:03d}", "Description ": name, "Type": kind,
            "S/N": f"{name[:2].upper()}{R.randrange(10**6, 10**7)}", "Site / Room": R.choice(SITES),
            "Qty": str(R.choice([1, 1, 1, 2, 3, 4])), "Cost (USD)": f"{price:.2f}",
            "Date Purchased": f"{day.month:02d}/{day.day:02d}/{day.year}",
            "Condition": R.choice(["In use"] * 6 + ["In storage", "In repair", "Retired"]),
            "Owner Email": f"{R.choice(PEOPLE)}@clinic.example", "Notes": "",
        })
    spots = list(range(240)); R.shuffle(spots)
    take = lambda n: [spots.pop() for _ in range(n)]

    # Things a rule can fix safely.
    for i in take(16): rows[i]["Cost (USD)"] = f"${float(rows[i]['Cost (USD)']):,.2f}"; note("money", i)
    for i in take(12): rows[i]["Description "] = f"  {rows[i]['Description ']} "; note("spaces", i)
    for i in take(14):
        rows[i]["Condition"] = {"In use": "ACTIVE", "In storage": "stored", "In repair": "Being repaired", "Retired": "disposed"}[rows[i]["Condition"]]; note("status words", i)
    for i in take(5): rows[i]["Owner Email"] = f"mailto:{rows[i]['Owner Email'].upper()}"; note("email form", i)

    # Things only the customer knows.
    for i in take(4):
        rows[i]["Date Purchased"] = f"{R.randrange(14, 29)}/{R.randrange(1, 13):02d}/{R.randrange(2022, 2026)}"; note("day first date", i)
    for i in take(7): rows[i]["Asset #"] = "0" + rows[i]["Asset #"][1:]; rows[i]["Asset #"] = rows[i]["Asset #"].lstrip("0"); note("lost zero", i)
    for i in take(3): rows[i]["Asset #"] = f"{R.uniform(1, 9):.2f}E+11"; note("rounded by Excel", i)
    for i in take(6): rows[i]["Condition"] = "Loaner"; note("unknown status", i)
    for i in take(3): rows[i]["Owner Email"] = rows[i]["Owner Email"].replace("@", " at "); note("bad email", i)
    for i in take(2): rows[i]["Description "] = ""; note("missing name", i)
    for i in take(2): rows[i]["Qty"] = "-1"; note("negative quantity", i)
    a, b = take(2); rows[b]["Asset #"] = rows[a]["Asset #"]; note("same code, different item", b)
    for i in take(3): rows.append(dict(rows[i])); note("exact copy", len(rows) - 1)
    for i in R.sample(range(240), 9): rows[i]["Notes"] = R.choice(["check warranty", "battery replaced", "ask Dana"])
    return rows, planted


if __name__ == "__main__":
    rows, planted = make()
    text = io.StringIO()
    out = csv.DictWriter(text, fieldnames=list(rows[0]), lineterminator="\n")
    out.writeheader(); out.writerows(rows)
    (ROOT / "data/sample.csv").write_text(text.getvalue())
    (ROOT / "data/sample.js").write_text("window.SAMPLE = " + json.dumps(text.getvalue()) + ";\n")
    (ROOT / "data/planted.json").write_text(json.dumps(planted, indent=1) + "\n")
    print(len(rows), "rows,", sum(map(len, planted.values())), "planted mistakes")
