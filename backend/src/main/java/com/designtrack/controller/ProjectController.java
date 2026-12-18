package com.designtrack.controller;

import com.designtrack.model.*;
import com.designtrack.repository.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.*;

@Slf4j
@RestController
@RequestMapping("/api")
@CrossOrigin(origins = "*")
@RequiredArgsConstructor
public class ProjectController {

    private final ProjectRepository projectRepo;
    private final RoomRepository roomRepo;
    private final ApprovalItemRepository approvalRepo;
    private final MilestoneRepository milestoneRepo;

    @GetMapping("/projects")
    public List<Project> listProjects(@RequestParam(defaultValue = "1") Long designerId) {
        return projectRepo.findByDesignerIdOrderByCreatedAtDesc(designerId);
    }

    @PostMapping("/projects")
    public Project createProject(@RequestBody Project project) {
        if (project.getShareToken() == null || project.getShareToken().isBlank()) {
            project.setShareToken(UUID.randomUUID().toString().replace("-", "").substring(0, 12));
        }
        Project saved = projectRepo.save(project);
        log.info("Created project id={} title={}", saved.getId(), saved.getTitle());
        return saved;
    }

    @PostMapping("/projects/{projectId}/rooms")
    public Room addRoom(@PathVariable Long projectId, @RequestBody Room room) {
        room.setProjectId(projectId);
        return roomRepo.save(room);
    }

    @PostMapping("/rooms/{roomId}/items")
    public ApprovalItem addApprovalItem(@PathVariable Long roomId, @RequestBody ApprovalItem item) {
        item.setRoomId(roomId);
        return approvalRepo.save(item);
    }

    @PostMapping("/projects/{projectId}/milestones")
    public Milestone addMilestone(@PathVariable Long projectId, @RequestBody Milestone milestone) {
        milestone.setProjectId(projectId);
        return milestoneRepo.save(milestone);
    }

    @PatchMapping("/milestones/{milestoneId}")
    public ResponseEntity<Milestone> updateMilestone(
            @PathVariable Long milestoneId,
            @RequestBody Map<String, Object> body) {
        return milestoneRepo.findById(milestoneId).map(m -> {
            if (body.containsKey("stageStatus")) m.setStageStatus((String) body.get("stageStatus"));
            if (body.containsKey("isPaid")) m.setIsPaid((Boolean) body.get("isPaid"));
            return ResponseEntity.ok(milestoneRepo.save(m));
        }).orElse(ResponseEntity.notFound().build());
    }

    // Public client share view
    @GetMapping("/share/{shareToken}")
    public ResponseEntity<Map<String, Object>> getSharedProject(@PathVariable String shareToken) {
        return projectRepo.findByShareToken(shareToken).map(project -> {
            List<Room> rooms = roomRepo.findByProjectIdOrderBySortOrderAsc(project.getId());
            List<Map<String, Object>> roomViews = new ArrayList<>();
            for (Room r : rooms) {
                Map<String, Object> rv = new LinkedHashMap<>();
                rv.put("room", r);
                rv.put("items", approvalRepo.findByRoomIdOrderByIdAsc(r.getId()));
                roomViews.add(rv);
            }
            Map<String, Object> payload = new LinkedHashMap<>();
            payload.put("project", project);
            payload.put("rooms", roomViews);
            payload.put("milestones", milestoneRepo.findByProjectIdOrderBySortOrderAsc(project.getId()));
            return ResponseEntity.ok(payload);
        }).orElse(ResponseEntity.notFound().build());
    }

    // Client approves or requests changes on an item
    @PatchMapping("/items/{itemId}/decision")
    public ResponseEntity<ApprovalItem> decideItem(
            @PathVariable Long itemId,
            @RequestBody Map<String, String> body) {
        return approvalRepo.findById(itemId).map(item -> {
            item.setStatus(body.getOrDefault("status", "APPROVED"));
            item.setClientComment(body.get("clientComment"));
            item.setUpdatedAt(Instant.now());
            ApprovalItem saved = approvalRepo.save(item);
            log.info("Client decision itemId={} status={}", itemId, saved.getStatus());
            return ResponseEntity.ok(saved);
        }).orElse(ResponseEntity.notFound().build());
    }
}
