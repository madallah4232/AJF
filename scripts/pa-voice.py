# يولّد مقاطع MP3 بصوت طبيعي (edge-tts — مجاني) للمقاطع الناقصة فقط، ويكتب pa/index.json
import asyncio, json, os, edge_tts
VOICE = {"ar": "ar-SA-ZariyahNeural", "en": "en-GB-SoniaNeural"}
RATE = {"ar": "-6%", "en": "-8%"}
jobs = json.load(open("pa-jobs.json", encoding="utf-8"))
os.makedirs("pa", exist_ok=True)
async def one(j):
    p = f"pa/{j['name']}.mp3"
    if os.path.exists(p) and os.path.getsize(p) > 0: return 0
    for t in range(3):
        try:
            await edge_tts.Communicate(j["text"], VOICE[j["lang"]], rate=RATE[j["lang"]]).save(p)
            if os.path.getsize(p) > 0: return 1
        except Exception as e: print("retry", j["name"], e); await asyncio.sleep(3)
    if os.path.exists(p): os.remove(p)
    return 0
async def main():
    n = 0
    for j in jobs: n += await one(j)
    have = sorted(f[:-4] for f in os.listdir("pa") if f.endswith(".mp3") and os.path.getsize("pa/" + f) > 0)
    json.dump(have, open("pa/index.json", "w"), separators=(",", ":"))
    print("new:", n, "total:", len(have))
asyncio.run(main())
