# 스토어 자동 배포 처음 설정

`.github/workflows/store.yml`이 Chrome 웹 스토어 API를 쓰려면, 저장소 소유자가 아래 설정을 한 번 해야 합니다. 서비스 계정 키나 저장소 secret은 만들지 않습니다.

## 1. Google Cloud (Cloud Shell에서 실행)

https://console.cloud.google.com 에서 프로젝트를 하나 고르거나 새로 만든 뒤, 오른쪽 위 Cloud Shell(`>_`)을 열고 실행합니다. `PROJECT_ID`만 바꾸면 됩니다.

```bash
PROJECT_ID=chrome-ext-cd
gcloud config set project "$PROJECT_ID"
PROJECT_NUMBER="$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')"

# API 켜기
gcloud services enable chromewebstore.googleapis.com iamcredentials.googleapis.com sts.googleapis.com iam.googleapis.com

# 스토어 업로드 전용 서비스 계정(프로젝트 권한은 주지 않음)
gcloud iam service-accounts create cws-publisher --display-name="Chrome Web Store publisher (GitHub Actions)"

# GitHub OIDC를 받는 Workload Identity 풀과 provider
gcloud iam workload-identity-pools create github --location=global --display-name="GitHub Actions"
gcloud iam workload-identity-pools providers create-oidc kone-base64-decoder \
  --location=global --workload-identity-pool=github \
  --issuer-uri="https://token.actions.githubusercontent.com" \
  --attribute-mapping="google.subject=assertion.sub,attribute.repository_id=assertion.repository_id" \
  --attribute-condition="assertion.repository_id=='1473202849' && assertion.repository_owner_id=='166977693' && assertion.event_name=='release' && assertion.workflow_ref.startsWith('starark957/kone-helper/.github/workflows/store.yml@refs/tags/v')"

# 이 저장소에서 온 토큰만 서비스 계정을 가장할 수 있게 함
gcloud iam service-accounts add-iam-policy-binding "cws-publisher@$PROJECT_ID.iam.gserviceaccount.com" \
  --role=roles/iam.workloadIdentityUser \
  --member="principalSet://iam.googleapis.com/projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/github/attribute.repository_id/1473202849"

echo "PROJECT_NUMBER=$PROJECT_NUMBER"
echo "SERVICE_ACCOUNT=cws-publisher@$PROJECT_ID.iam.gserviceaccount.com"
```

- `1473202849`·`166977693`는 이 저장소와 소유자 계정의 GitHub 숫자 ID입니다. 저장소 이름이 바뀌거나 다른 사람이 같은 이름으로 저장소를 만들어도 통과하지 못합니다.
- 조건 때문에 `release` 이벤트로 태그(`v*`)에서 도는 `store.yml`만 토큰을 받습니다. PR·브랜치 push에서 도는 워크플로는 받지 못합니다.

## 2. Chrome 웹 스토어 개발자 대시보드

https://chrome.google.com/webstore/devconsole/

1. **계정(Account)** 메뉴에서 서비스 계정 칸에 위에서 나온 `cws-publisher@…iam.gserviceaccount.com`을 추가합니다(게시자당 1개).
2. **게시자 설정(Publisher › Settings)** 에서 게시자 ID(Publisher ID)를 확인합니다.

## 3. store.yml 값

`.github/workflows/store.yml` 맨 위 `env`에 아래 값이 들어 있습니다. 모두 비밀값이 아닙니다.

| 이름 | 값 | 어디서 |
| --- | --- | --- |
| `EXTENSION_ID` | `mokhlgnoagmdbodhondofohijipocooe` | 대시보드 항목의 패키지 탭 |
| `PUBLISHER_ID` | `f16d2545-a329-4a98-8e54-8c5f88723cc5` | 2-2의 게시자 ID |
| `GCP_PROJECT_NUMBER` | `941904729537` | 1에서 출력된 `PROJECT_NUMBER` (프로젝트 `chrome-ext-cd`) |
| `SERVICE_ACCOUNT` | `cws-publisher@chrome-ext-cd.iam.gserviceaccount.com` | 1에서 출력된 `SERVICE_ACCOUNT` |

## 저장소 이름을 바꿨을 때

provider의 조건에 저장소 이름이 들어 있어서, 이름을 바꾸면 조건도 고쳐야 스토어 배포가 됩니다. 고치기 전에 Release를 게시하면 `Google STS 토큰 교환` 단계에서 실패합니다. 숫자 ID는 이름을 바꿔도 그대로이고, provider ID(`kone-base64-decoder`)는 바꿀 수 없어서 예전 이름을 계속 씁니다.

```bash
gcloud iam workload-identity-pools providers update-oidc kone-base64-decoder \
  --project=chrome-ext-cd --location=global --workload-identity-pool=github \
  --attribute-condition="assertion.repository_id=='1473202849' && assertion.repository_owner_id=='166977693' && assertion.event_name=='release' && assertion.workflow_ref.startsWith('starark957/<새-이름>/.github/workflows/store.yml@refs/tags/v')"
```

## 다른 확장 저장소에 쓰기

프로젝트, 서비스 계정, 풀, 대시보드 설정은 같이 씁니다(게시자당 서비스 계정은 1개). 새 저장소마다 provider와 사용 허락만 추가하고, `store.yml`을 복사해 `EXTENSION_ID`·`WIF_PROVIDER`를 바꿉니다.

```bash
gcloud iam workload-identity-pools providers create-oidc <저장소-이름> \
  --location=global --workload-identity-pool=github \
  --issuer-uri="https://token.actions.githubusercontent.com" \
  --attribute-mapping="google.subject=assertion.sub,attribute.repository_id=assertion.repository_id" \
  --attribute-condition="assertion.repository_id=='<저장소-ID>' && assertion.repository_owner_id=='166977693' && assertion.event_name=='release' && assertion.workflow_ref.startsWith('starark957/<저장소-이름>/.github/workflows/store.yml@refs/tags/v')"
gcloud iam service-accounts add-iam-policy-binding "cws-publisher@chrome-ext-cd.iam.gserviceaccount.com" \
  --role=roles/iam.workloadIdentityUser \
  --member="principalSet://iam.googleapis.com/projects/941904729537/locations/global/workloadIdentityPools/github/attribute.repository_id/<저장소-ID>"
```

같은 서비스 계정은 같은 게시자의 모든 확장에 올릴 수 있습니다. 어느 확장에 올릴지는 각 저장소의 `store.yml`이 정합니다.

## 되돌리기

- 자동 배포를 멈추려면 대시보드에서 서비스 계정을 빼거나, provider를 끕니다.
  `gcloud iam workload-identity-pools providers update-oidc kone-base64-decoder --location=global --workload-identity-pool=github --disabled`
