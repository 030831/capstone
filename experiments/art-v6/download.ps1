# 모델 파일 내려받기(Hugging Face 공식 저장소, 커밋 고정). PC에서 실행.
$w = "C:\Users\kdhc6\Desktop\quest\capstone\claude\experiments\art_v6"
$m = "C:\ComfyUI_windows_portable\ComfyUI\models"
$zi = "https://huggingface.co/Comfy-Org/Z-Image-Turbo/resolve/6fc90a3b1b653e935a0d175e260736de25b84df5/split_files"
$fk = "https://huggingface.co/Comfy-Org/Flux-2-Klein-4B/resolve/5b3abca5c0dc1ecd4eaf3340868d09063fc1c965/split_files"
$br = "https://huggingface.co/ZhengPeng7/BiRefNet/resolve/e2bf8e4460fc8fa32bba5ea4d94b3233d367b0e4"
$dl = @(
  @("$br/birefnet.py", "$w\birefnet\birefnet.py"),
  @("$br/BiRefNet_config.py", "$w\birefnet\BiRefNet_config.py"),
  @("$br/config.json", "$w\birefnet\config.json"),
  @("$br/model.safetensors", "$w\birefnet\model.safetensors"),
  @("$zi/vae/ae.safetensors", "$m\vae\ae.safetensors"),
  @("$fk/vae/flux2-vae.safetensors", "$m\vae\flux2-vae.safetensors"),
  @("$zi/text_encoders/qwen_3_4b.safetensors", "$m\text_encoders\qwen_3_4b.safetensors"),
  @("$zi/diffusion_models/z_image_turbo_bf16.safetensors", "$m\diffusion_models\z_image_turbo_bf16.safetensors"),
  @("$fk/diffusion_models/flux-2-klein-4b.safetensors", "$m\diffusion_models\flux-2-klein-4b.safetensors")
)
$log = "$w\logs\download.log"
foreach ($d in $dl) {
  if (Test-Path $d[1]) { Add-Content $log "skip $($d[1])"; continue }
  $t0 = Get-Date
  & curl.exe -sS -L --retry 5 -C - -o "$($d[1]).part" $d[0]
  if ($LASTEXITCODE -eq 0) { Move-Item -Force "$($d[1]).part" $d[1]; Add-Content $log "ok $($d[1]) $([int]((Get-Date)-$t0).TotalSeconds)s" }
  else { Add-Content $log "FAIL $($d[1]) code $LASTEXITCODE" }
}
Add-Content $log "ALLDONE"
