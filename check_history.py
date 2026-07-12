import json
import os

transcript_path = r"C:\Users\JP\.gemini\antigravity-ide\brain\4503f722-9e93-4f28-9e23-3e45a19242cc\.system_generated\logs\transcript_full.jsonl"
files_seen = set()

with open(transcript_path, 'r', encoding='utf-8') as f:
    for line in f:
        try:
            data = json.loads(line)
            
            # Check tool outputs for view_file
            if data.get("type") == "ENVIRONMENT_RESPONSE":
                for resp in data.get("tool_responses", []):
                    if resp["name"] == "view_file":
                        output = resp.get("response", {}).get("output", "")
                        if "File Path:" in output:
                            path_line = [l for l in output.split('\n') if l.startswith("File Path:")]
                            if path_line:
                                path = path_line[0].replace("File Path: `file:///", "").replace("`", "").replace("/", "\\")
                                if path not in files_seen:
                                    print(f"Found initial state for: {path} in view_file")
                                    files_seen.add(path)
        except Exception as e:
            pass
