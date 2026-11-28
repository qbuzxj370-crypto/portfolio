# 2026-11-29 이미지 테스트가 Windows에서만 임시 폴더를 못 지움

- 증상: 이미지 처리 테스트의 정리 단계(`rmSync`)가 `EPERM, Permission denied`로 실패했다. 처리 자체는 성공했다.
- 원인: Sharp는 파일 경로로 연 입력을 내부 캐시에 잡아 둔다. Windows는 열려 있는 파일을 지울 수 없어서, 테스트가 만든 파생 이미지를 `sharp(path)`로 다시 읽은 뒤 폴더를 지우지 못했다. Linux(CI)에서는 생기지 않는 문제다.
- 해결: 테스트에서 `sharp.cache(false)`를 켜고, 결과 파일은 `readFileSync`로 읽은 버퍼를 Sharp에 넘긴다. 처리 스크립트(`scripts/images.ts`)는 처음부터 파일을 버퍼로 읽어 쓰므로 같은 문제가 없다.
- 다시 생기지 않게: Sharp에 파일 경로를 직접 넘기지 않고 버퍼를 넘긴다.
