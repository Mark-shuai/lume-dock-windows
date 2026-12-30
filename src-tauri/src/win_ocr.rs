use serde::Serialize;
use std::path::Path;

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct OcrResult {
    pub ok: bool,
    pub supported: bool,
    pub text: String,
    pub lines: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

fn is_cjk(c: char) -> bool {
    matches!(
        c as u32,
        0x4E00..=0x9FFF
            | 0x3400..=0x4DBF
            | 0x3000..=0x303F
            | 0xFF00..=0xFFEF
            | 0x3040..=0x30FF
            | 0xAC00..=0xD7AF
    )
}

fn is_cjk_punct(c: char) -> bool {
    matches!(c as u32, 0x3000..=0x303F | 0xFF00..=0xFFEF)
}

/// Cleans WinRT OCR output where CJK engines insert spaces between adjacent Chinese/Japanese characters
/// while preserving spaces between Latin words and numbers.
pub fn normalize_ocr_line(raw: &str) -> String {
    let chars: Vec<char> = raw.trim().chars().collect();
    if chars.is_empty() {
        return String::new();
    }
    let mut out = String::with_capacity(raw.len());
    let mut i = 0usize;
    while i < chars.len() {
        let ch = chars[i];
        if ch.is_whitespace() {
            while i + 1 < chars.len() && chars[i + 1].is_whitespace() {
                i += 1;
            }
            let prev = out.chars().last();
            let next = chars.get(i + 1).copied();
            match (prev, next) {
                (Some(p), Some(n))
                    if (is_cjk(p) && is_cjk(n)) || is_cjk_punct(p) || is_cjk_punct(n) =>
                {
                    // Drop artificial WinRT inter-character space between CJK glyphs or around full-width punctuation
                }
                (Some(_), Some(_)) => out.push(' '),
                _ => {}
            }
        } else if !ch.is_control() {
            out.push(ch);
        }
        i += 1;
    }
    out.trim().to_string()
}

pub fn join_ocr_lines(raw_lines: &[String]) -> (String, Vec<String>) {
    let cleaned: Vec<String> = raw_lines
        .iter()
        .map(|line| normalize_ocr_line(line))
        .filter(|line| !line.is_empty())
        .collect();
    let full = cleaned.join("\n");
    (full, cleaned)
}

#[cfg(windows)]
mod platform {
    use super::{join_ocr_lines, OcrResult};
    use windows::core::Interface;
    use windows::Foundation::{AsyncStatus, IAsyncInfo};
    use windows::Graphics::Imaging::BitmapDecoder;
    use windows::Media::Ocr::OcrEngine;
    use windows::Storage::Streams::{
        DataWriter, IOutputStream, IRandomAccessStream, InMemoryRandomAccessStream,
    };
    use windows::Win32::System::Com::{CoInitializeEx, CoUninitialize, COINIT_MULTITHREADED};

    struct MtaGuard(bool);
    impl MtaGuard {
        fn enter() -> Self {
            let ok = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED).is_ok() };
            Self(ok)
        }
    }
    impl Drop for MtaGuard {
        fn drop(&mut self) {
            if self.0 {
                unsafe { CoUninitialize() };
            }
        }
    }

    fn wait_winrt_info<I: Interface>(op: &I, timeout_ms: u64) -> bool {
        let Ok(info) = op.cast::<IAsyncInfo>() else {
            return false;
        };
        let deadline = std::time::Instant::now() + std::time::Duration::from_millis(timeout_ms);
        loop {
            match info.Status() {
                Ok(AsyncStatus::Completed) => return true,
                Ok(AsyncStatus::Started) => {
                    if std::time::Instant::now() >= deadline {
                        let _ = info.Cancel();
                        return false;
                    }
                    std::thread::sleep(std::time::Duration::from_millis(12));
                }
                _ => return false,
            }
        }
    }

    pub fn ocr_image_bytes(bytes: &[u8]) -> OcrResult {
        if bytes.is_empty() {
            return OcrResult {
                ok: false,
                supported: true,
                text: String::new(),
                lines: Vec::new(),
                message: Some("图片数据为空".into()),
            };
        }
        let _mta = MtaGuard::enter();

        let engine = match OcrEngine::TryCreateFromUserProfileLanguages() {
            Ok(e) => e,
            Err(_) => {
                return OcrResult {
                    ok: false,
                    supported: true,
                    text: String::new(),
                    lines: Vec::new(),
                    message: Some(
                        "未检测到 Windows 离线 OCR 语言包，请在系统「设置 -> 时间和语言」中安装中文或英文语言包".into(),
                    ),
                };
            }
        };

        let Ok(mem_stream) = InMemoryRandomAccessStream::new() else {
            return OcrResult {
                ok: false,
                supported: true,
                text: String::new(),
                lines: Vec::new(),
                message: Some("初始化内存图像流失败".into()),
            };
        };

        let Ok(out_stream) = mem_stream.cast::<IOutputStream>() else {
            return OcrResult {
                ok: false,
                supported: true,
                text: String::new(),
                lines: Vec::new(),
                message: Some("转换输出流失败".into()),
            };
        };
        let Ok(writer) = DataWriter::CreateDataWriter(&out_stream) else {
            return OcrResult {
                ok: false,
                supported: true,
                text: String::new(),
                lines: Vec::new(),
                message: Some("创建图像写入器失败".into()),
            };
        };
        if writer.WriteBytes(bytes).is_err() {
            return OcrResult {
                ok: false,
                supported: true,
                text: String::new(),
                lines: Vec::new(),
                message: Some("写入图片字节流失败".into()),
            };
        }
        if let Ok(store_op) = writer.StoreAsync() {
            if !wait_winrt_info(&store_op, 2500) || store_op.GetResults().is_err() {
                return OcrResult {
                    ok: false,
                    supported: true,
                    text: String::new(),
                    lines: Vec::new(),
                    message: Some("缓存图片流超时".into()),
                };
            }
        }
        let _ = writer.DetachStream();
        let _ = mem_stream.Seek(0);

        let Ok(rand_stream) = mem_stream.cast::<IRandomAccessStream>() else {
            return OcrResult {
                ok: false,
                supported: true,
                text: String::new(),
                lines: Vec::new(),
                message: Some("转换随机访问流失败".into()),
            };
        };

        let Ok(dec_op) = BitmapDecoder::CreateAsync(&rand_stream) else {
            return OcrResult {
                ok: false,
                supported: true,
                text: String::new(),
                lines: Vec::new(),
                message: Some("解码图片格式失败".into()),
            };
        };
        if !wait_winrt_info(&dec_op, 3000) {
            return OcrResult {
                ok: false,
                supported: true,
                text: String::new(),
                lines: Vec::new(),
                message: Some("图片解码超时".into()),
            };
        }
        let Ok(decoder) = dec_op.GetResults() else {
            return OcrResult {
                ok: false,
                supported: true,
                text: String::new(),
                lines: Vec::new(),
                message: Some("不支持的图片编码".into()),
            };
        };

        let Ok(bmp_op) = decoder.GetSoftwareBitmapAsync() else {
            return OcrResult {
                ok: false,
                supported: true,
                text: String::new(),
                lines: Vec::new(),
                message: Some("转换 SoftwareBitmap 失败".into()),
            };
        };
        if !wait_winrt_info(&bmp_op, 3000) {
            return OcrResult {
                ok: false,
                supported: true,
                text: String::new(),
                lines: Vec::new(),
                message: Some("转换位图超时".into()),
            };
        }
        let Ok(bitmap) = bmp_op.GetResults() else {
            return OcrResult {
                ok: false,
                supported: true,
                text: String::new(),
                lines: Vec::new(),
                message: Some("读取解码位图失败".into()),
            };
        };

        let Ok(ocr_op) = engine.RecognizeAsync(&bitmap) else {
            return OcrResult {
                ok: false,
                supported: true,
                text: String::new(),
                lines: Vec::new(),
                message: Some("调用 Windows OCR 引擎失败".into()),
            };
        };
        if !wait_winrt_info(&ocr_op, 5000) {
            return OcrResult {
                ok: false,
                supported: true,
                text: String::new(),
                lines: Vec::new(),
                message: Some("离线文字识别超时".into()),
            };
        }
        let Ok(res) = ocr_op.GetResults() else {
            return OcrResult {
                ok: false,
                supported: true,
                text: String::new(),
                lines: Vec::new(),
                message: Some("获取识别结果失败".into()),
            };
        };

        let mut raw_lines = Vec::new();
        if let Ok(lines) = res.Lines() {
            let count = lines.Size().unwrap_or(0);
            for i in 0..count {
                if let Ok(line) = lines.GetAt(i) {
                    if let Ok(txt) = line.Text() {
                        raw_lines.push(txt.to_string_lossy());
                    }
                }
            }
        }
        if raw_lines.is_empty() {
            if let Ok(txt) = res.Text() {
                let s = txt.to_string_lossy();
                if !s.trim().is_empty() {
                    raw_lines.push(s);
                }
            }
        }
        let (text, lines) = join_ocr_lines(&raw_lines);
        if text.is_empty() {
            return OcrResult {
                ok: false,
                supported: true,
                text: String::new(),
                lines: Vec::new(),
                message: Some("图片中未识别到有效文字".into()),
            };
        }
        OcrResult {
            ok: true,
            supported: true,
            text,
            lines,
            message: None,
        }
    }
}

#[cfg(not(windows))]
mod platform {
    use super::OcrResult;

    pub fn ocr_image_bytes(_bytes: &[u8]) -> OcrResult {
        OcrResult {
            ok: false,
            supported: false,
            text: String::new(),
            lines: Vec::new(),
            message: Some("Windows 原生离线 OCR 仅在 Windows 10/11 上可用".into()),
        }
    }
}

pub fn ocr_image_bytes(bytes: &[u8]) -> OcrResult {
    if bytes.len() > 20 * 1024 * 1024 {
        return OcrResult {
            ok: false,
            supported: cfg!(windows),
            text: String::new(),
            lines: Vec::new(),
            message: Some("图片体积超过 20 MB 限制".into()),
        };
    }
    platform::ocr_image_bytes(bytes)
}

pub fn ocr_image_file(path: &Path) -> OcrResult {
    let Ok(meta) = std::fs::metadata(path) else {
        return OcrResult {
            ok: false,
            supported: cfg!(windows),
            text: String::new(),
            lines: Vec::new(),
            message: Some("找不到目标图片文件".into()),
        };
    };
    if !meta.is_file() || meta.len() == 0 || meta.len() > 20 * 1024 * 1024 {
        return OcrResult {
            ok: false,
            supported: cfg!(windows),
            text: String::new(),
            lines: Vec::new(),
            message: Some("图片文件无效或超出 20 MB 限制".into()),
        };
    }
    match std::fs::read(path) {
        Ok(bytes) => ocr_image_bytes(&bytes),
        Err(e) => OcrResult {
            ok: false,
            supported: cfg!(windows),
            text: String::new(),
            lines: Vec::new(),
            message: Some(format!("读取图片失败：{e}")),
        },
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cjk_ocr_line_normalization_removes_inter_hanzi_spaces_but_preserves_english() {
        assert_eq!(normalize_ocr_line("验 证 码 ： 4 8 2 9 1 0"), "验证码：4 8 2 9 1 0");
        assert_eq!(normalize_ocr_line("您 的 登 录 密 码"), "您的登录密码");
        assert_eq!(normalize_ocr_line("Hello   Lume   Dock  2026"), "Hello Lume Dock 2026");
        assert_eq!(normalize_ocr_line("使 用 Lume Dock 更 高 效"), "使用 Lume Dock 更高效");
    }

    #[test]
    fn join_ocr_lines_drops_blank_lines_and_keeps_order() {
        let (text, lines) = join_ocr_lines(&[
            "  第 一 行  ".into(),
            "   ".into(),
            "Second Line".into(),
        ]);
        assert_eq!(lines, vec!["第一行", "Second Line"]);
        assert_eq!(text, "第一行\nSecond Line");
    }
}
