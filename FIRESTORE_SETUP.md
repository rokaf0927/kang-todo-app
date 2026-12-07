# Firestore 설정

앱은 Firebase 프로젝트 `kang-todo-app`의 Cloud Firestore에 할 일을 저장합니다. 로그인 화면은 없으며, Firebase 익명 인증으로 브라우저별 사용자 ID를 만든 뒤 해당 사용자 경로만 읽고 씁니다.

## Firebase Console에서 한 번 설정

1. Firebase Console에서 `kang-todo-app` 프로젝트를 엽니다.
2. **Authentication → 시작하기 → 로그인 방법**에서 **익명(Anonymous)** 인증을 사용 설정합니다.
3. **Firestore Database**에서 데이터베이스를 만듭니다.
4. Firestore의 **규칙** 탭에 이 폴더의 `firestore.rules` 내용을 붙여 넣고 게시합니다. 규칙을 게시하지 않으면 읽기와 쓰기가 거부됩니다.
5. 배포할 웹 주소를 Authentication의 **승인된 도메인**에 추가합니다. 로컬 개발은 `localhost`에서 실행합니다.

익명 인증을 사용하므로 로그인 없이 현재 브라우저의 할 일을 동기화할 수 있습니다. 별도의 기기나 브라우저에서는 다른 익명 사용자로 취급되어 같은 할 일 목록이 보이지 않습니다.

## 로컬에서 실행

파일을 직접 열면 앱은 로컬 저장 모드로 작동합니다. Firestore 동기화를 사용하려면 HTTP 주소로 열어야 합니다. 로컬 개발은 아래처럼 웹 서버를 실행하세요. PowerShell에서:

```powershell
Set-Location 'C:\Pdata\TodoList'
py -m http.server 8000
```

그 다음 브라우저에서 `http://localhost:8000`을 엽니다. Python 런처가 없다면 VS Code의 Live Server로 폴더를 열어도 됩니다.

## 저장 위치

```text
users/{익명 사용자 ID}/tasks/{할 일 문서 ID}
```

이전 버전이 `localStorage`에 저장했던 할 일은 해당 브라우저에서 Firestore 연결이 되면 한 번 이전합니다.
