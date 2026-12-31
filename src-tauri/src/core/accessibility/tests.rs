use super::*;

mod test_accessibility_status {
    use super::*;

    #[test]
    fn test_macos_trusted_is_granted() {
        assert_eq!(accessibility_status(Platform::MacOs, || true), AccessibilityStatus::Granted);
    }

    #[test]
    fn test_macos_untrusted_is_denied() {
        assert_eq!(accessibility_status(Platform::MacOs, || false), AccessibilityStatus::Denied);
    }

    #[test]
    fn test_other_platforms_are_always_granted() {
        for platform in [Platform::Windows, Platform::Linux, Platform::Other] {
            assert_eq!(accessibility_status(platform, || false), AccessibilityStatus::Granted);
            assert_eq!(accessibility_status(platform, || true), AccessibilityStatus::Granted);
        }
    }

    #[test]
    fn test_check_never_runs_off_macos() {
        for platform in [Platform::Windows, Platform::Linux, Platform::Other] {
            let mut calls = 0;
            let _ = accessibility_status(platform, || {
                calls += 1;
                false
            });
            assert_eq!(calls, 0, "{platform:?} must not run the check");
        }
    }

    #[test]
    fn test_check_runs_exactly_once_on_macos() {
        let mut calls = 0;
        let _ = accessibility_status(Platform::MacOs, || {
            calls += 1;
            true
        });
        assert_eq!(calls, 1);
    }

    #[test]
    fn test_a_grant_made_later_is_seen_by_the_next_check() {
        let mut trusted = false;
        assert_eq!(accessibility_status(Platform::MacOs, || trusted), AccessibilityStatus::Denied);
        trusted = true;
        assert_eq!(accessibility_status(Platform::MacOs, || trusted), AccessibilityStatus::Granted);
    }
}

mod test_status_serialization {
    use super::*;

    #[test]
    fn test_granted_serializes_to_the_word_the_frontend_compares_with() {
        assert_eq!(serde_json::to_value(AccessibilityStatus::Granted).unwrap(), serde_json::json!("granted"));
    }

    #[test]
    fn test_denied_serializes_to_the_word_the_frontend_compares_with() {
        assert_eq!(serde_json::to_value(AccessibilityStatus::Denied).unwrap(), serde_json::json!("denied"));
    }
}

mod test_settings_invocation {
    use super::*;

    #[test]
    fn test_macos_opens_the_accessibility_pane_with_the_open_tool() {
        let invocation = settings_invocation(Platform::MacOs).unwrap();
        assert_eq!(invocation.program, "open");
        assert_eq!(
            invocation.args,
            vec!["x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility"]
        );
    }

    #[test]
    fn test_other_platforms_have_no_settings_pane_to_open() {
        for platform in [Platform::Windows, Platform::Linux, Platform::Other] {
            assert!(settings_invocation(platform).is_none(), "{platform:?}");
        }
    }
}

mod test_open_settings {
    use super::*;

    #[test]
    fn test_macos_runs_the_invocation_once() {
        let mut seen = Vec::new();
        let result = open_settings(Platform::MacOs, |invocation| {
            seen.push((invocation.program, invocation.args.clone()));
            Ok(())
        });
        assert_eq!(result, Ok(()));
        assert_eq!(seen.len(), 1);
        assert_eq!(seen[0].0, "open");
        assert_eq!(seen[0].1, vec![ACCESSIBILITY_SETTINGS_URL]);
    }

    #[test]
    fn test_macos_passes_the_runner_failure_on() {
        let result = open_settings(Platform::MacOs, |_| Err("open exited with status 1".to_string()));
        assert_eq!(result, Err("open exited with status 1".to_string()));
    }

    #[test]
    fn test_other_platforms_succeed_without_running_anything() {
        for platform in [Platform::Windows, Platform::Linux, Platform::Other] {
            let mut calls = 0;
            let result = open_settings(platform, |_| {
                calls += 1;
                Err("must not run".to_string())
            });
            assert_eq!(result, Ok(()), "{platform:?}");
            assert_eq!(calls, 0, "{platform:?}");
        }
    }
}

mod test_run_invocation {
    use super::*;

    #[cfg(unix)]
    #[test]
    fn test_a_successful_program_is_ok() {
        let invocation = OpenInvocation { program: "true", args: Vec::new() };
        assert_eq!(run_invocation(&invocation), Ok(()));
    }

    #[cfg(unix)]
    #[test]
    fn test_a_failing_program_reports_its_status() {
        let invocation = OpenInvocation { program: "false", args: Vec::new() };
        let error = run_invocation(&invocation).unwrap_err();
        assert!(error.contains("false"), "{error}");
    }

    #[test]
    fn test_a_missing_program_reports_that_it_could_not_start() {
        let invocation = OpenInvocation { program: "humidi-no-such-program", args: Vec::new() };
        let error = run_invocation(&invocation).unwrap_err();
        assert!(error.contains("humidi-no-such-program"), "{error}");
    }
}

mod test_current_status {
    use super::*;

    #[cfg(not(target_os = "macos"))]
    #[test]
    fn test_current_status_is_granted_off_macos() {
        assert_eq!(current_status(), AccessibilityStatus::Granted);
    }

    #[cfg(not(target_os = "macos"))]
    #[test]
    fn test_prompting_is_granted_off_macos() {
        assert_eq!(prompt_status(), AccessibilityStatus::Granted);
    }
}
