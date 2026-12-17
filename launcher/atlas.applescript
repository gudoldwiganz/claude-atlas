-- Claude Atlas: bật server (nếu chưa chạy) rồi mở giao diện. Chỉ chạy trên máy (127.0.0.1).
set repo to "/Users/TruongDinhDucTri/Personal/claude-atlas"
set running to do shell script "lsof -t -iTCP:4747 -sTCP:LISTEN >/dev/null 2>&1 && echo yes || echo no"
if running is "no" then
	do shell script "cd " & quoted form of repo & " && PATH=/opt/homebrew/bin:/usr/local/bin:$PATH nohup node apps/server/src/server.ts --no-open > /tmp/atlas-server.log 2>&1 &"
	delay 4
end if
open location "http://127.0.0.1:4747"
