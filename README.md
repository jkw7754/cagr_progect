# cagr_progect

Vercel 기반의 자산 수익률 기록 및 CAGR 계산 웹 애플리케이션입니다.

## Live Demo
- [cagrcalculater.vercel.app](https://cagrcalculater.vercel.app/)

## 주요 기능
- **특정 시점 수익률 산출 및 기록**: 기준 시점의 초기 자산, 최종 자산, 투자 기간을 입력하여 연평균 성장률(CAGR)을 계산하고 저장합니다.
- **정기 납입 흐름 반영**: 주기적인 추가 납입금 환경을 고려한 수익률 계산이 가능합니다.

## 계산 공식
$$\text{CAGR} = \left( \frac{\text{Ending Value}}{\text{Beginning Value}} \right)^{\frac{1}{n}} - 1$$

## To-Do
- 기간별 전체 자산 변동 추이 시각화 그래프 구현
- 복수 마일스톤 저장 및 데이터 비교 기능