package com.designtrack.controller;

import com.designtrack.model.Friend;
import com.designtrack.model.GroupExpense;
import com.designtrack.model.SplitGroup;
import com.designtrack.repository.FriendRepository;
import com.designtrack.repository.GroupExpenseRepository;
import com.designtrack.repository.SplitGroupRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestTemplate;

import java.math.BigDecimal;
import java.net.URI;
import java.util.*;

@Slf4j
@RestController
@RequestMapping("/api/splitwise")
@CrossOrigin(origins = "*")
@RequiredArgsConstructor
public class SplitwiseController {

    private final FriendRepository friendRepo;
    private final SplitGroupRepository groupRepo;
    private final GroupExpenseRepository expenseRepo;
    private final RestTemplate restTemplate = new RestTemplate();

    @Value("${splitwise.client-id:}")
    private String clientId;

    @Value("${splitwise.client-secret:}")
    private String clientSecret;

    @Value("${splitwise.redirect-uri:http://localhost:8080/api/splitwise/callback}")
    private String redirectUri;

    @Value("${app.frontend-url:http://localhost:5173}")
    private String frontendUrl;

    @GetMapping("/status")
    public Map<String, Object> status() {
        boolean configured = clientId != null && !clientId.isBlank() && clientSecret != null && !clientSecret.isBlank();
        return Map.of("configured", configured, "redirectUri", redirectUri);
    }

    @GetMapping("/auth-url")
    public ResponseEntity<Map<String, String>> authUrl(@RequestParam Long userId) {
        if (clientId == null || clientId.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "SPLITWISE_CLIENT_ID is not configured"));
        }
        String url = "https://secure.splitwise.com/oauth/authorize?response_type=code"
                + "&client_id=" + clientId
                + "&redirect_uri=" + redirectUri
                + "&state=" + userId;
        return ResponseEntity.ok(Map.of("url", url));
    }

    @GetMapping("/callback")
    @SuppressWarnings("unchecked")
    public ResponseEntity<Void> callback(@RequestParam String code, @RequestParam Long state) {
        HttpHeaders tokenHeaders = new HttpHeaders();
        tokenHeaders.setContentType(MediaType.APPLICATION_FORM_URLENCODED);
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("grant_type", "authorization_code");
        form.add("client_id", clientId);
        form.add("client_secret", clientSecret);
        form.add("redirect_uri", redirectUri);
        form.add("code", code);

        Map<String, Object> tokenRes = restTemplate.postForObject(
                "https://secure.splitwise.com/oauth/token",
                new HttpEntity<>(form, tokenHeaders),
                Map.class
        );
        if (tokenRes == null || !tokenRes.containsKey("access_token")) {
            return ResponseEntity.status(HttpStatus.FOUND)
                    .location(URI.create(frontendUrl + "/?splitwise=error"))
                    .build();
        }

        String accessToken = (String) tokenRes.get("access_token");
        importSplitwiseData(state, accessToken);

        return ResponseEntity.status(HttpStatus.FOUND)
                .location(URI.create(frontendUrl + "/?splitwise=imported"))
                .build();
    }

    @SuppressWarnings("unchecked")
    private void importSplitwiseData(Long userId, String accessToken) {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(accessToken);
        HttpEntity<Void> entity = new HttpEntity<>(headers);

        // 1. Import Friends
        ResponseEntity<Map> friendsRes = restTemplate.exchange(
                "https://secure.splitwise.com/api/v3.0/get_friends", HttpMethod.GET, entity, Map.class);
        List<Map<String, Object>> swFriends = (List<Map<String, Object>>) friendsRes.getBody().get("friends");
        if (swFriends != null) {
            for (Map<String, Object> sf : swFriends) {
                String email = (String) sf.get("email");
                String first = Objects.toString(sf.get("first_name"), "");
                String last = Objects.toString(sf.get("last_name"), "");
                if (email != null && !email.isBlank()) {
                    Friend f = new Friend();
                    f.setUserId(userId);
                    f.setFriendName((first + " " + last).trim());
                    f.setFriendEmail(email.toLowerCase());
                    friendRepo.save(f);
                }
            }
        }

        // 2. Import Groups & their Expenses
        ResponseEntity<Map> groupsRes = restTemplate.exchange(
                "https://secure.splitwise.com/api/v3.0/get_groups", HttpMethod.GET, entity, Map.class);
        List<Map<String, Object>> swGroups = (List<Map<String, Object>>) groupsRes.getBody().get("groups");
        if (swGroups != null) {
            for (Map<String, Object> sg : swGroups) {
                Number swGroupId = (Number) sg.get("id");
                if (swGroupId == null || swGroupId.longValue() == 0) continue;

                List<Map<String, Object>> members = (List<Map<String, Object>>) sg.get("members");
                List<String> memberNames = new ArrayList<>();
                if (members != null) {
                    for (Map<String, Object> m : members) {
                        memberNames.add(Objects.toString(m.get("first_name"), "Member"));
                    }
                }

                SplitGroup localGroup = new SplitGroup();
                localGroup.setUserId(userId);
                localGroup.setName(Objects.toString(sg.get("name"), "Splitwise Group"));
                localGroup.setMembersCsv(String.join(", ", memberNames));
                SplitGroup savedGroup = groupRepo.save(localGroup);

                ResponseEntity<Map> expRes = restTemplate.exchange(
                        "https://secure.splitwise.com/api/v3.0/get_expenses?group_id=" + swGroupId + "&limit=50",
                        HttpMethod.GET, entity, Map.class);
                List<Map<String, Object>> swExpenses = (List<Map<String, Object>>) expRes.getBody().get("expenses");
                if (swExpenses != null) {
                    for (Map<String, Object> se : swExpenses) {
                        if (Boolean.TRUE.equals(se.get("deleted_at") != null)) continue;
                        GroupExpense ge = new GroupExpense();
                        ge.setGroupId(savedGroup.getId());
                        ge.setDescription(Objects.toString(se.get("description"), "Expense"));
                        ge.setAmount(new BigDecimal(Objects.toString(se.get("cost"), "0")));
                        ge.setExpenseDate(Objects.toString(se.get("date"), "").substring(0, Math.min(10, Objects.toString(se.get("date"), "").length())));
                        ge.setPaidBy(memberNames.isEmpty() ? "Me" : memberNames.get(0));
                        ge.setSplitType("EQUAL");
                        expenseRepo.save(ge);
                    }
                }
            }
        }
        log.info("Imported Splitwise OAuth data for userId={}", userId);
    }
}
