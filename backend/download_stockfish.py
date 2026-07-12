import urllib.request
import zipfile
import io
import os
import sys

def main():
    url = "https://github.com/official-stockfish/Stockfish/releases/download/sf_18/stockfish-windows-x86-64.zip"
    backend_dir = os.path.dirname(os.path.abspath(__file__))
    dest_dir = os.path.join(backend_dir, "stockfish")
    dest_exe = os.path.join(dest_dir, "stockfish-windows-x86-64.exe")

    if not os.path.exists(dest_dir):
        os.makedirs(dest_dir)

    print(f"Downloading Stockfish from {url}...")
    try:
        req = urllib.request.Request(
            url, 
            headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'}
        )
        with urllib.request.urlopen(req) as response:
            zip_data = response.read()
    except Exception as e:
        print(f"Failed to download Stockfish: {e}")
        sys.exit(1)

    print("Extracting executable...")
    try:
        with zipfile.ZipFile(io.BytesIO(zip_data)) as z:
            found = False
            for member in z.namelist():
                if member.endswith(".exe"):
                    source = z.open(member)
                    target = open(dest_exe, "wb")
                    with source, target:
                        target.write(source.read())
                    print(f"Extracted {member} to {dest_exe}")
                    found = True
                    break
            if not found:
                print("No executable (.exe) found in the zip archive.")
                sys.exit(1)
    except Exception as e:
        print(f"Failed to extract Stockfish: {e}")
        sys.exit(1)

    print("Done successfully!")

if __name__ == "__main__":
    main()
